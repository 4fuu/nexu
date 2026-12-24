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
    use std::io::{self, Read, Write};
    use std::ptr::{self, null_mut};
    use std::sync::Arc;
    use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
    use std::time::{Duration, Instant};

    use windows_sys::Win32::Foundation::{
        CloseHandle, DUPLICATE_SAME_ACCESS, DuplicateHandle, ERROR_IO_PENDING, ERROR_NO_DATA, ERROR_PIPE_BUSY,
        ERROR_PIPE_CONNECTED, GENERIC_ALL, GENERIC_READ, GENERIC_WRITE, GetLastError, HANDLE, INVALID_HANDLE_VALUE,
        WAIT_OBJECT_0, WAIT_TIMEOUT,
    };
    use windows_sys::Win32::Security::{
        ACL, ACL_REVISION, ACCESS_ALLOWED_ACE, AddAccessAllowedAce, GetLengthSid, GetTokenInformation, InitializeAcl,
        InitializeSecurityDescriptor, SECURITY_ATTRIBUTES, SECURITY_DESCRIPTOR, SE_DACL_PROTECTED, SetSecurityDescriptorControl,
        SetSecurityDescriptorDacl, SetSecurityDescriptorOwner, TOKEN_QUERY, TOKEN_USER, TokenUser,
    };
    use windows_sys::Win32::Storage::FileSystem::{
        CreateFileW, FILE_FLAG_FIRST_PIPE_INSTANCE, FILE_FLAG_OVERLAPPED, FILE_SHARE_READ, FILE_SHARE_WRITE, OPEN_EXISTING,
        PIPE_ACCESS_DUPLEX, ReadFile, SECURITY_IDENTIFICATION, SECURITY_SQOS_PRESENT, WriteFile,
    };
    use windows_sys::Win32::System::IO::{CancelIoEx, GetOverlappedResult, OVERLAPPED};
    use windows_sys::Win32::System::Pipes::{
        ConnectNamedPipe, DisconnectNamedPipe, PIPE_REJECT_REMOTE_CLIENTS, PIPE_READMODE_BYTE, PIPE_TYPE_BYTE, PIPE_UNLIMITED_INSTANCES,
        PIPE_WAIT, WaitNamedPipeW,
    };
    use windows_sys::Win32::System::Threading::{
        CreateEventW, GetCurrentProcess, INFINITE, OpenProcessToken, SetEvent, WaitForMultipleObjects, WaitForSingleObject,
    };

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
            let open_mode = PIPE_ACCESS_DUPLEX | FILE_FLAG_OVERLAPPED | if first { FILE_FLAG_FIRST_PIPE_INSTANCE } else { 0 };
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

    const NO_TIMEOUT: u64 = u64::MAX;

    struct Shared {
        read_ms: AtomicU64,
        write_ms: AtomicU64,
        stopped: AtomicBool,
        stop_event: HANDLE,
    }

    // The handles are thread-safe Win32 objects; timeouts are atomic and
    // shutdown is a manual-reset event every thread waits on.
    unsafe impl Send for Shared {}
    unsafe impl Sync for Shared {}

    impl Shared {
        fn new() -> io::Result<Self> {
            // SAFETY: null attributes and name make an unnamed manual-reset event.
            let stop_event = unsafe { CreateEventW(ptr::null(), 1, 0, ptr::null()) };
            if stop_event.is_null() {
                return Err(io::Error::last_os_error());
            }
            Ok(Self {
                read_ms: AtomicU64::new(NO_TIMEOUT),
                write_ms: AtomicU64::new(NO_TIMEOUT),
                stopped: AtomicBool::new(false),
                stop_event,
            })
        }

        fn timeout_ms(d: Option<Duration>) -> u64 {
            d.map(|d| d.as_millis().min((u32::MAX as u128 - 1) as u128) as u64).unwrap_or(NO_TIMEOUT)
        }

        fn timeout(ms: u64) -> Option<Duration> {
            (ms != NO_TIMEOUT).then(|| Duration::from_millis(ms))
        }

        fn stop(&self) {
            self.stopped.store(true, Ordering::SeqCst);
            // SAFETY: the event is open for as long as `self` exists.
            unsafe { SetEvent(self.stop_event) };
        }
    }

    impl Drop for Shared {
        fn drop(&mut self) {
            // SAFETY: the event belongs to this Shared and all streams are gone.
            unsafe { CloseHandle(self.stop_event) };
        }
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

        pub fn accept(&mut self, stop: &AtomicBool) -> io::Result<PipeStream> {
            let handle = self.pending.take().ok_or_else(|| io::Error::other("named pipe listener is closed"))?;
            loop {
                if stop.load(Ordering::SeqCst) {
                    // SAFETY: `handle` is an open unconsumed instance.
                    unsafe { CloseHandle(handle) };
                    return Err(io::Error::new(io::ErrorKind::Interrupted, "named pipe listener stopped"));
                }
                // SAFETY: null attributes and name make an unnamed manual-reset event.
                let event = unsafe { CreateEventW(ptr::null(), 1, 0, ptr::null()) };
                if event.is_null() {
                    let err = io::Error::last_os_error();
                    // SAFETY: `handle` is an open unconsumed instance.
                    unsafe { CloseHandle(handle) };
                    return Err(err);
                }
                // SAFETY: zeroed OVERLAPPED with our event is valid for one operation.
                let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
                ov.hEvent = event;
                // SAFETY: `handle` is an open overlapped pipe instance.
                let ok = unsafe { ConnectNamedPipe(handle, &mut ov) };
                let err = if ok == 0 {
                    // SAFETY: read immediately after the failed call.
                    unsafe { GetLastError() }
                } else {
                    0
                };
                let mut retry = false;
                let mut failure = None;
                if ok == 0 && err == ERROR_NO_DATA {
                    // The client closed before connecting: reuse the instance.
                    // SAFETY: the failed call left the handle usable.
                    unsafe { DisconnectNamedPipe(handle) };
                    retry = true;
                } else if ok == 0 && err != ERROR_PIPE_CONNECTED && err != ERROR_IO_PENDING {
                    failure = Some(io::Error::from_raw_os_error(err as i32));
                } else if ok == 0 && err == ERROR_IO_PENDING {
                    loop {
                        // Poll so a server stop cannot be stuck in connect.
                        // SAFETY: `event` is a valid event handle.
                        let wait = unsafe { WaitForSingleObject(event, 100) };
                        if wait == WAIT_OBJECT_0 {
                            let mut transferred = 0u32;
                            // SAFETY: `ov` belongs to the pending connect on `handle`.
                            if unsafe { GetOverlappedResult(handle, &ov, &mut transferred, 0) } != 0 {
                                break;
                            }
                            // SAFETY: read immediately after GetOverlappedResult failed.
                            let e = unsafe { GetLastError() };
                            if e == ERROR_PIPE_CONNECTED {
                                break;
                            }
                            if e == ERROR_NO_DATA {
                                // SAFETY: the connect failed without a client; reuse the instance.
                                unsafe { DisconnectNamedPipe(handle) };
                                retry = true;
                                break;
                            }
                            failure = Some(io::Error::from_raw_os_error(e as i32));
                            break;
                        } else if wait == WAIT_TIMEOUT {
                            if stop.load(Ordering::SeqCst) {
                                // SAFETY: cancel the pending connect and wait
                                // for it to finish before closing the event.
                                unsafe {
                                    CancelIoEx(handle, &ov);
                                    let mut transferred = 0u32;
                                    GetOverlappedResult(handle, &ov, &mut transferred, 1);
                                }
                                failure = Some(io::Error::new(io::ErrorKind::Interrupted, "named pipe listener stopped"));
                                break;
                            }
                        } else {
                            // SAFETY: read immediately after the failed wait.
                            let e = unsafe { GetLastError() };
                            // SAFETY: cancel and drain the pending connect.
                            unsafe {
                                CancelIoEx(handle, &ov);
                                let mut transferred = 0u32;
                                GetOverlappedResult(handle, &ov, &mut transferred, 1);
                            }
                            failure = Some(io::Error::from_raw_os_error(e as i32));
                            break;
                        }
                    }
                }
                // SAFETY: the event is ours and no operation uses it now.
                unsafe { CloseHandle(event) };
                if retry {
                    continue;
                }
                if let Some(e) = failure {
                    // SAFETY: `handle` is still owned here and the operation completed.
                    unsafe { CloseHandle(handle) };
                    if !stop.load(Ordering::SeqCst) && e.kind() != io::ErrorKind::Interrupted {
                        if let Ok(next) = create_instance(&self.name, false) {
                            self.pending = Some(next);
                        }
                    }
                    return Err(e);
                }
                match create_instance(&self.name, false) {
                    Ok(next) => self.pending = Some(next),
                    Err(e) => {
                        // SAFETY: `handle` was not handed out yet.
                        unsafe { CloseHandle(handle) };
                        return Err(e);
                    }
                }
                return PipeStream::from_handle(handle);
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

    pub struct PipeStream {
        handle: HANDLE,
        shared: Arc<Shared>,
    }

    // A pipe handle can be used from another thread; access is synchronized by
    // overlapped I/O and the shared stop event.
    unsafe impl Send for PipeStream {}

    impl PipeStream {
        fn from_handle(handle: HANDLE) -> io::Result<Self> {
            let shared = Shared::new().inspect_err(|_| {
                // SAFETY: `handle` was not wrapped yet.
                unsafe { CloseHandle(handle) };
            })?;
            Ok(Self { handle, shared: Arc::new(shared) })
        }

        pub fn try_clone(&self) -> io::Result<Self> {
            let mut dup: HANDLE = null_mut();
            // SAFETY: source and target processes are the current process and
            // `dup` is a valid out pointer.
            let ok = unsafe {
                DuplicateHandle(
                    GetCurrentProcess(),
                    self.handle,
                    GetCurrentProcess(),
                    &mut dup,
                    0,
                    0,
                    DUPLICATE_SAME_ACCESS,
                )
            };
            if ok == 0 {
                return Err(io::Error::last_os_error());
            }
            Ok(Self { handle: dup, shared: Arc::clone(&self.shared) })
        }

        pub fn shutdown(&self) {
            self.shared.stop();
            // Cancel what this handle is doing; a cloned handle wakes on the
            // shared stop event and cancels its own operation.
            // SAFETY: `self.handle` is open for the stream's lifetime.
            unsafe { CancelIoEx(self.handle, ptr::null()) };
        }

        pub fn set_timeout(&self, read: Option<Duration>, write: Option<Duration>) -> io::Result<()> {
            self.shared.read_ms.store(Shared::timeout_ms(read), Ordering::SeqCst);
            self.shared.write_ms.store(Shared::timeout_ms(write), Ordering::SeqCst);
            Ok(())
        }

        fn io(&self, buf: *mut u8, len: usize, write: bool, timeout: Option<Duration>) -> io::Result<usize> {
            if self.shared.stopped.load(Ordering::SeqCst) {
                return Err(io::Error::new(io::ErrorKind::BrokenPipe, "named pipe is closed"));
            }
            if len == 0 {
                return Ok(0);
            }
            let len = len.min(u32::MAX as usize) as u32;
            // SAFETY: null attributes and name make an unnamed manual-reset event.
            let event = unsafe { CreateEventW(ptr::null(), 1, 0, ptr::null()) };
            if event.is_null() {
                return Err(io::Error::last_os_error());
            }
            // SAFETY: zeroed OVERLAPPED with our event is valid for one operation.
            let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
            ov.hEvent = event;
            let result = (|| -> io::Result<usize> {
                // SAFETY: `buf`/`len` describe the caller's buffer and `ov` is valid.
                let ok = unsafe {
                    if write {
                        WriteFile(self.handle, buf as *const u8, len, ptr::null_mut(), &mut ov)
                    } else {
                        ReadFile(self.handle, buf, len, ptr::null_mut(), &mut ov)
                    }
                };
                let mut transferred = 0u32;
                if ok != 0 {
                    // With overlapped handles the result is in the OVERLAPPED.
                    // SAFETY: the operation completed synchronously.
                    if unsafe { GetOverlappedResult(self.handle, &ov, &mut transferred, 0) } == 0 {
                        return Err(io::Error::last_os_error());
                    }
                    return Ok(transferred as usize);
                }
                // SAFETY: read immediately after the failed call.
                let err = unsafe { GetLastError() };
                if err != ERROR_IO_PENDING {
                    return Err(io::Error::from_raw_os_error(err as i32));
                }
                let handles = [self.shared.stop_event, event];
                let wait_ms = timeout
                    .map(|d| d.as_millis().min((u32::MAX as u128 - 1) as u128) as u32)
                    .unwrap_or(INFINITE);
                // SAFETY: both handles are valid and `handles` lives for the call.
                let wait = unsafe { WaitForMultipleObjects(2, handles.as_ptr(), 0, wait_ms) };
                if wait == WAIT_OBJECT_0 + 1 {
                    // SAFETY: the I/O event is signaled.
                    if unsafe { GetOverlappedResult(self.handle, &ov, &mut transferred, 0) } == 0 {
                        return Err(io::Error::last_os_error());
                    }
                    return Ok(transferred as usize);
                }
                // Stop event, timeout, or a failed wait: cancel and drain the
                // operation before returning so `ov` and the buffer stay valid.
                // SAFETY: the operation is pending on this handle.
                unsafe {
                    CancelIoEx(self.handle, &ov);
                    let mut n = 0u32;
                    GetOverlappedResult(self.handle, &ov, &mut n, 1);
                }
                if wait == WAIT_TIMEOUT {
                    Err(io::Error::new(io::ErrorKind::TimedOut, "named pipe I/O timed out"))
                } else if wait == WAIT_OBJECT_0 {
                    Err(io::Error::new(io::ErrorKind::BrokenPipe, "named pipe is closed"))
                } else {
                    // SAFETY: read immediately after the failed wait.
                    let e = unsafe { GetLastError() };
                    Err(io::Error::from_raw_os_error(e as i32))
                }
            })();
            // SAFETY: no operation uses the event now.
            unsafe { CloseHandle(event) };
            result
        }
    }

    impl Drop for PipeStream {
        fn drop(&mut self) {
            // SAFETY: this stream owns the handle; clones have their own.
            unsafe { CloseHandle(self.handle) };
        }
    }

    impl Read for PipeStream {
        fn read(&mut self, buf: &mut [u8]) -> io::Result<usize> {
            let timeout = Shared::timeout(self.shared.read_ms.load(Ordering::SeqCst));
            self.io(buf.as_mut_ptr(), buf.len(), false, timeout)
        }
    }

    impl Write for PipeStream {
        fn write(&mut self, buf: &[u8]) -> io::Result<usize> {
            let timeout = Shared::timeout(self.shared.write_ms.load(Ordering::SeqCst));
            self.io(buf.as_ptr() as *mut u8, buf.len(), true, timeout)
        }

        fn flush(&mut self) -> io::Result<()> {
            // Each write is already in the pipe; FlushFileBuffers would wait
            // for the peer to read it.
            Ok(())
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
                    SECURITY_SQOS_PRESENT | SECURITY_IDENTIFICATION | FILE_FLAG_OVERLAPPED,
                    null_mut(),
                )
            };
            if handle != INVALID_HANDLE_VALUE {
                return PipeStream::from_handle(handle);
            }
            // SAFETY: read immediately after the failed call.
            let err = unsafe { GetLastError() };
            if err == ERROR_PIPE_BUSY && Instant::now() < deadline {
                // Another client is being accepted; wait briefly for the
                // next instance the server creates.
                let wait = deadline
                    .saturating_duration_since(Instant::now())
                    .as_millis()
                    .min(500)
                    .max(1) as u32;
                // SAFETY: `wide` is NUL-terminated.
                unsafe { WaitNamedPipeW(wide.as_ptr(), wait) };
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
    fn pipe_test_name(tag: &str) -> String {
        format!(
            "nexu-rex-test-{tag}-{}-{}",
            std::process::id(),
            std::time::SystemTime::now().duration_since(std::time::UNIX_EPOCH).unwrap().as_nanos()
        )
    }

    #[cfg(windows)]
    #[test]
    fn named_pipe_round_trip() {
        use std::io::{Read, Write};
        use std::sync::atomic::AtomicBool;
        use std::sync::mpsc;
        use std::time::Duration;
        let name = pipe_test_name("round");
        let mut listener = PipeListener::bind(&name).unwrap();
        let stop = AtomicBool::new(false);
        let (tx, rx) = mpsc::channel();
        let server = std::thread::spawn(move || {
            let result = (|| -> std::io::Result<()> {
                let mut stream = listener.accept(&stop)?;
                stream.set_timeout(Some(Duration::from_secs(5)), Some(Duration::from_secs(5)))?;
                let mut buf = [0u8; 4];
                stream.read_exact(&mut buf)?;
                assert_eq!(&buf, b"ping");
                stream.write_all(b"pong")?;
                Ok(())
            })();
            let _ = tx.send(result);
        });
        let mut client = connect(&endpoint(&name)).unwrap();
        client.set_timeout(Some(Duration::from_secs(5)), Some(Duration::from_secs(5))).unwrap();
        client.write_all(b"ping").unwrap();
        let mut buf = [0u8; 4];
        client.read_exact(&mut buf).unwrap();
        assert_eq!(&buf, b"pong");
        rx.recv_timeout(Duration::from_secs(10)).expect("server finished").unwrap();
        server.join().unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn named_pipe_writes_while_read_blocks() {
        use std::io::{Read, Write};
        use std::sync::atomic::AtomicBool;
        use std::sync::mpsc;
        use std::time::Duration;
        let name = pipe_test_name("duplex");
        let mut listener = PipeListener::bind(&name).unwrap();
        let stop = AtomicBool::new(false);
        let (done_tx, done_rx) = mpsc::channel();
        let server = std::thread::spawn(move || {
            let result = (|| -> std::io::Result<()> {
                let stream = listener.accept(&stop)?;
                stream.set_timeout(Some(Duration::from_secs(5)), Some(Duration::from_secs(5)))?;
                let mut reader = stream.try_clone()?;
                let mut writer = stream;
                let (got_tx, got_rx) = mpsc::channel();
                let reading = std::thread::spawn(move || {
                    let mut buf = [0u8; 4];
                    let result = reader.read_exact(&mut buf).map(|_| buf);
                    let _ = got_tx.send(result.map_err(|e| e.kind()));
                });
                // Let the reader block, then write on the other clone. A
                // synchronous handle would block this write behind the read.
                std::thread::sleep(Duration::from_millis(100));
                writer.write_all(b"pong")?;
                let got = got_rx.recv_timeout(Duration::from_secs(10)).map_err(std::io::Error::other)?;
                assert_eq!(got.unwrap(), *b"ping");
                reading.join().unwrap();
                writer.shutdown();
                Ok(())
            })();
            let _ = done_tx.send(result);
        });
        let mut client = connect(&endpoint(&name)).unwrap();
        client.set_timeout(Some(Duration::from_secs(5)), Some(Duration::from_secs(5))).unwrap();
        let mut buf = [0u8; 4];
        client.read_exact(&mut buf).unwrap();
        assert_eq!(&buf, b"pong");
        client.write_all(b"ping").unwrap();
        done_rx.recv_timeout(Duration::from_secs(10)).expect("server finished").unwrap();
        server.join().unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn named_pipe_read_times_out_and_shutdown_wakes_a_blocked_read() {
        use std::io::Read;
        use std::sync::atomic::AtomicBool;
        use std::sync::mpsc;
        use std::time::{Duration, Instant};
        let name = pipe_test_name("shutdown");
        let mut listener = PipeListener::bind(&name).unwrap();
        let stop = AtomicBool::new(false);
        let (done_tx, done_rx) = mpsc::channel();
        let server = std::thread::spawn(move || {
            let result = (|| -> std::io::Result<(bool, bool)> {
                let mut stream = listener.accept(&stop)?;
                stream.set_timeout(Some(Duration::from_millis(200)), Some(Duration::from_secs(5)))?;
                let mut buf = [0u8; 1];
                let started = Instant::now();
                let timed = matches!(stream.read(&mut buf), Err(e) if e.kind() == std::io::ErrorKind::TimedOut);
                let timed = timed && started.elapsed() < Duration::from_secs(3);
                stream.set_timeout(None, Some(Duration::from_secs(5)))?;
                let stopper = stream.try_clone()?;
                std::thread::spawn(move || {
                    std::thread::sleep(Duration::from_millis(200));
                    stopper.shutdown();
                });
                let woke = matches!(stream.read(&mut buf), Err(e) if e.kind() == std::io::ErrorKind::BrokenPipe);
                Ok((timed, woke))
            })();
            let _ = done_tx.send(result);
        });
        let _client = connect(&endpoint(&name)).unwrap();
        let (timed, woke) = done_rx
            .recv_timeout(Duration::from_secs(10))
            .expect("server finished")
            .unwrap();
        assert!(timed, "a read with no data should time out");
        assert!(woke, "shutdown should wake a blocked read");
        server.join().unwrap();
    }

    #[cfg(windows)]
    #[test]
    fn named_pipe_accept_wakes_on_stop() {
        use std::io;
        use std::sync::Arc;
        use std::sync::atomic::AtomicBool;
        use std::sync::mpsc;
        use std::time::Duration;
        let name = pipe_test_name("accept");
        let mut listener = PipeListener::bind(&name).unwrap();
        let stop = Arc::new(AtomicBool::new(false));
        let thread_stop = Arc::clone(&stop);
        let (tx, rx) = mpsc::channel();
        let server = std::thread::spawn(move || {
            let kind = listener.accept(&thread_stop).err().map(|e| e.kind());
            let _ = tx.send(kind);
        });
        std::thread::sleep(Duration::from_millis(200));
        stop.store(true, std::sync::atomic::Ordering::SeqCst);
        let kind = rx.recv_timeout(Duration::from_secs(5)).expect("accept woke on stop").unwrap();
        assert_eq!(kind, io::ErrorKind::Interrupted);
        server.join().unwrap();
    }
}
