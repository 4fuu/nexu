//! Windows named pipes for Nexu's private Rex control channel.
//!
//! The server creates one pipe name per instance. Its DACL allows only the
//! current user's SID, the pipe rejects remote clients, and its first
//! instance is exclusive. Clients connect to `npipe://NAME`, which maps to
//! `\\.\pipe\NAME` on Windows.

/// The URL-like form stored in `server.json` and passed as `REX_SERVER`.
pub fn endpoint(name: &str) -> String {
    format!("npipe://{name}")
}

/// The pipe name of an `npipe://` endpoint. A name is a single path
/// component: it cannot escape `\\.\pipe\` or name another pipe directory.
pub fn endpoint_name(endpoint: &str) -> Option<&str> {
    let name = endpoint.strip_prefix("npipe://")?;
    let valid = !name.is_empty() && !name.chars().any(|c| c == '\\' || c == '/' || c == '\0');
    valid.then_some(name)
}

#[cfg(windows)]
mod windows_pipe {
    use super::*;
    use std::ffi::c_void;
    use std::io;
    use std::fs::File;
    use std::os::windows::io::{AsRawHandle, FromRawHandle, RawHandle};
    use std::ptr::{self, null_mut};
    use std::time::{Duration, Instant};

    use windows_sys::Win32::Foundation::{
        CloseHandle, ERROR_NO_DATA, ERROR_PIPE_BUSY, ERROR_PIPE_CONNECTED, GENERIC_ALL, GENERIC_READ, GENERIC_WRITE, GetLastError, HANDLE,
        INVALID_HANDLE_VALUE,
    };
    use windows_sys::Win32::Security::{
        ACL, ACL_REVISION, ACCESS_ALLOWED_ACE, AddAccessAllowedAce, GetLengthSid, GetTokenInformation, InitializeAcl,
        InitializeSecurityDescriptor, SECURITY_ATTRIBUTES, SECURITY_DESCRIPTOR, SE_DACL_PROTECTED, SetSecurityDescriptorControl,
        SetSecurityDescriptorDacl, SetSecurityDescriptorOwner, TOKEN_QUERY, TOKEN_USER, TokenUser,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        CreateFileW, FILE_FLAG_FIRST_PIPE_INSTANCE, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING, PIPE_ACCESS_DUPLEX,
        SECURITY_IDENTIFICATION, SECURITY_SQOS_PRESENT,
    };
    use windows_sys::Win32::System::IO::CancelIoEx;
    use windows_sys::Win32::System::Pipes::{
        ConnectNamedPipe, DisconnectNamedPipe, PIPE_REJECT_REMOTE_CLIENTS, PIPE_READMODE_BYTE, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES,
        PIPE_WAIT, WaitNamedPipeW,
    };
    use windows_sys::Win32::System::Threading::{GetCurrentProcess, OpenProcessToken};

    use std::io::{Read, Write};

    fn pipe_path(name: &str) -> Vec<u16> {
        format!(r"\\.\pipe\{name}").encode_utf16().chain(std::iter::once(0)).collect()
    }

    /// Creates one named pipe instance whose DACL admits only this user's
    /// SID and whose server end rejects remote connections.
    fn create_instance(name: &str, first: bool) -> io::Result<HANDLE> {
        let wide = pipe_path(name);
        let mut token: HANDLE = null_mut();
        // SAFETY: the handle pointers are valid locals and the call only
        // writes the token handle.
        if unsafe { OpenProcessToken(GetCurrentProcess(), TOKEN_QUERY, &mut token) } == 0 {
            return Err(io::Error::last_os_error());
        }
        let result = (|| -> io::Result<HANDLE> {
            let mut len = 0u32;
            // SAFETY: a null buffer with length 0 asks for the needed size.
            unsafe { GetTokenInformation(token, TokenUser, null_mut(), 0, &mut len) };
            if len == 0 {
                return Err(io::Error::last_os_error());
            }
            let mut info = vec![0u64; (len as usize).div_ceil(8)];
            // SAFETY: `info` is writable and at least `len` bytes.
            if unsafe { GetTokenInformation(token, TokenUser, info.as_mut_ptr().cast(), len, &mut len) } == 0 {
                return Err(io::Error::last_os_error());
            }
            // SAFETY: GetTokenInformation wrote a TOKEN_USER at the aligned
            // start of `info`; its SID lives in the same allocation.
            let user = unsafe { &*(info.as_ptr() as *const TOKEN_USER) };
            let sid = user.User.Sid;
            // SAFETY: `sid` points to the SID returned in `info`.
            let sid_len = unsafe { GetLengthSid(sid) } as usize;
            let acl_bytes = std::mem::size_of::<ACL>() + std::mem::size_of::<ACCESS_ALLOWED_ACE>() - std::mem::size_of::<u32>() + sid_len;
            let mut acl_buf = vec![0u64; acl_bytes.div_ceil(8)];
            let acl = acl_buf.as_mut_ptr() as *mut ACL;
            // SAFETY: `acl` is writable, aligned and large enough for one ACE.
            if unsafe { InitializeAcl(acl, acl_bytes as u32, ACL_REVISION) } == 0 {
                return Err(io::Error::last_os_error());
            }
            // SAFETY: `acl` has room for an access-allowed ACE for `sid`.
            if unsafe { AddAccessAllowedAce(acl, ACL_REVISION, GENERIC_ALL, sid) } == 0 {
                return Err(io::Error::last_os_error());
            }
            let mut sd = SECURITY_DESCRIPTOR::default();
            let sdp = &mut sd as *mut SECURITY_DESCRIPTOR as *mut c_void;
            // SAFETY: `sd` is a valid SECURITY_DESCRIPTOR to initialize.
            if unsafe { InitializeSecurityDescriptor(sdp, 1) } == 0 {
                return Err(io::Error::last_os_error());
            }
            // SAFETY: `acl` stays alive until CreateNamedPipeW returns.
            if unsafe { SetSecurityDescriptorDacl(sdp, 1, acl as *const ACL, 0) } == 0 {
                return Err(io::Error::last_os_error());
            }
            // A protected owner-only DACL: no inherited ACEs can widen it.
            // SAFETY: `sd` is initialized and `sid` lives in `info`.
            unsafe {
                let _ = SetSecurityDescriptorOwner(sdp, sid, 0);
                let _ = SetSecurityDescriptorControl(sdp, SE_DACL_PROTECTED, SE_DACL_PROTECTED);
            }
            let sa = SECURITY_ATTRIBUTES {
                nLength: std::mem::size_of::<SECURITY_ATTRIBUTES>() as u32,
                lpSecurityDescriptor: sdp,
                bInheritHandle: 0,
            };
            let open_mode = PIPE_ACCESS_DUPLEX | if first { FILE_FLAG_FIRST_PIPE_INSTANCE } else { 0 };
            let pipe_mode = PIPE_TYPE_BYTE | PIPE_READMODE_BYTE | PIPE_WAIT | PIPE_REJECT_REMOTE_CLIENTS;
            // SAFETY: all pointers are valid for the duration of the call;
            // `CreateNamedPipeW` copies the security descriptor.
            let handle = unsafe {
                windows_sys::Win32::System::Pipes::CreateNamedPipeW(
                    wide.as_ptr(),
                    open_mode,
                    pipe_mode,
                    PIPE_UNLIMITED_INSTANCES,
                    64 * 1024,
                    64 * 1024,
                    0,
                    &sa,
                )
            };
            if handle == INVALID_HANDLE_VALUE {
                return Err(io::Error::last_os_error());
            }
            Ok(handle)
        })();
        // SAFETY: `token` was opened above and is no longer used.
        unsafe { CloseHandle(token) };
        result
    }

    pub struct PipeListener {
        name: String,
        pending: Option<HANDLE>,
    }

    // The raw handles belong to this listener and are only used on its
    // accept thread.
    unsafe impl Send for PipeListener {}

    impl PipeListener {
        pub fn bind(name: &str) -> io::Result<Self> {
            if endpoint_name(&endpoint(name)).is_none() {
                return Err(io::Error::new(io::ErrorKind::InvalidInput, "named pipe name must be one path component"));
            }
            let pending = create_instance(name, true)?;
            Ok(Self { name: name.to_owned(), pending: Some(pending) })
        }

        pub fn accept(&mut self) -> io::Result<PipeStream> {
            let handle = self.pending.take().ok_or_else(|| io::Error::other("named pipe listener is closed"))?;
            loop {
                // SAFETY: `handle` is an open named pipe server instance; a
                // null OVERLAPPED uses synchronous mode.
                let ok = unsafe { ConnectNamedPipe(handle, null_mut()) };
                let err = if ok == 0 {
                    // SAFETY: read immediately after the failed call.
                    unsafe { GetLastError() }
                } else {
                    0
                };
                if ok != 0 || err == ERROR_PIPE_CONNECTED {
                    match create_instance(&self.name, false) {
                        Ok(next) => self.pending = Some(next),
                        Err(e) => {
                            // SAFETY: `handle` was not handed out yet.
                            unsafe { CloseHandle(handle) };
                            return Err(e);
                        }
                    }
                    // SAFETY: `handle` is a connected pipe instance owned by
                    // the returned stream from here on.
                    let file = unsafe { File::from_raw_handle(handle as RawHandle) };
                    return Ok(PipeStream(file));
                }
                if err == ERROR_NO_DATA {
                    // The client closed before connecting: reuse the instance.
                    // SAFETY: `handle` remains a valid server instance.
                    unsafe { DisconnectNamedPipe(handle) };
                    continue;
                }
                // SAFETY: `handle` is still an open unconsumed instance.
                unsafe { CloseHandle(handle) };
                return Err(io::Error::from_raw_os_error(err as i32));
            }
        }
    }

    impl Drop for PipeListener {
        fn drop(&mut self) {
            if let Some(handle) = self.pending.take() {
                // SAFETY: the listener owns this handle.
                unsafe { CloseHandle(handle) };
            }
        }
    }

    pub struct PipeStream(File);

    impl PipeStream {
        pub fn try_clone(&self) -> io::Result<Self> {
            Ok(Self(self.0.try_clone()?))
        }

        pub fn shutdown(&self) {
            let handle = self.0.as_raw_handle() as HANDLE;
            // SAFETY: `handle` is open; cancelling its pending I/O unblocks
            // the reader when a writer finishes first.
            unsafe {
                CancelIoEx(handle, ptr::null());
                DisconnectNamedPipe(handle);
            }
        }

        pub fn set_timeout(&self, _read: Option<Duration>, _write: Option<Duration>) -> io::Result<()> {
            // Synchronous named pipes have no socket-style timeout; access is
            // already limited to this user's SID.
            Ok(())
        }
    }

    impl Read for PipeStream {
        fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
            self.0.read(buf)
        }
    }

    impl Write for PipeStream {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            self.0.write(buf)
        }

        fn flush(&mut self) -> io::Result<()> {
            self.0.flush()
        }
    }

    pub fn connect(endpoint: &str) -> io::Result<PipeStream> {
        let name = endpoint_name(endpoint)
            .ok_or_else(|| io::Error::new(io::ErrorKind::InvalidInput, format!("invalid named pipe endpoint {endpoint:?}")))?;
        let wide = pipe_path(name);
        let deadline = Instant::now() + Duration::from_secs(5);
        loop {
            // SAFETY: `wide` is NUL-terminated; null attributes and template
            // are valid for opening an existing pipe.
            let handle = unsafe {
                CreateFileW(
                    wide.as_ptr(),
                    GENERIC_READ | GENERIC_WRITE,
                    FILE_SHARE_READ | FILE_SHARE_WRITE,
                    ptr::null(),
                    OPEN_EXISTING,
                    SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION,
                    null_mut(),
                )
            };
            if handle != INVALID_HANDLE_VALUE {
                // SAFETY: the handle was just returned by CreateFileW and its
                // ownership transfers to the File.
                let file = unsafe { File::from_raw_handle(handle as RawHandle) };
                return Ok(PipeStream(file));
            }
            // SAFETY: read immediately after the failed call.
            let err = unsafe { GetLastError() };
            if err == ERROR_PIPE_BUSY && Instant::now() < deadline {
                // Another client is being accepted; wait briefly for the
                // next instance the server creates.
                // SAFETY: `wide` is NUL-terminated.
                unsafe { WaitNamedPipeW(wide.as_ptr(), 500) };
                continue;
            }
            return Err(io::Error::from_raw_os_error(err as i32));
        }
    }
}

#[cfg(windows)]
pub use windows_pipe::{PipeListener, PipeStream, connect};

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pipe_endpoints_are_one_path_component() {
        assert_eq!(endpoint("nexu-rex-1-ab"), "npipe://nexu-rex-1-ab");
        assert_eq!(endpoint_name("npipe://nexu-rex-1-ab"), Some("nexu-rex-1-ab"));
        assert_eq!(endpoint_name("npipe://"), None);
        assert_eq!(endpoint_name("npipe://../other"), None);
        assert_eq!(endpoint_name("npipe://a\\b"), None);
        assert_eq!(endpoint_name("unix:///tmp/x"), None);
    }

    #[cfg(windows)]
    #[test]
    fn named_pipe_round_trip() {
        use std::io::{Read, Write};
        let name = format!("nexu-rex-test-{}-{}", std::process::id(), std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos());
        let mut listener = PipeListener::bind(&name).unwrap();
        let server = std::thread::spawn(move || {
            let mut stream = listener.accept().unwrap();
            let mut buf = [0u8; 4];
            stream.read_exact(&mut buf).unwrap();
            assert_eq!(&buf, b"ping");
            stream.write_all(b"pong").unwrap();
        });
        let mut client = connect(&endpoint(&name)).unwrap();
        client.write_all(b"ping").unwrap();
        let mut buf = [0u8; 4];
        client.read_exact(&mut buf).unwrap();
        assert_eq!(&buf, b"pong");
        server.join().unwrap();
    }
}
