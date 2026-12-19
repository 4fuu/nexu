-- The `rex` API for Rex plugins, on Nex. Rex plugins are plain Lua 5.1:
-- they register actions and keys, show pickers, open windows and splits,
-- and run programs. What Nex has no counterpart for answers
-- `nil, "Nex does not support …"`, as a refused Rex call does.

local N = __nex
__nex = nil

rex = { version = "1.0.1", app = "nex", json = {}, ui = {}, session = {}, layout = {} }

local actions, order, binds = {}, {}, {}

-- The plugin a chunk belongs to: `plugins/<name>/…`, `plugins/<name>.lua`,
-- else the file's name (init.lua for the config itself).
local function plugin_of(level)
  local info = debug.getinfo(level + 1, "S")
  local src = (info and info.source) or ""
  return src:match("[/\\]plugins[/\\]([^/\\]+)[/\\]")
    or src:match("[/\\]plugins[/\\]([^/\\]+)%.lua$")
    or src:match("([^/\\]+)$")
    or "init.lua"
end

function rex.action(spec)
  if type(spec) ~= "table" or type(spec.name) ~= "string" or type(spec.run) ~= "function" then
    error("rex.action needs { name = \"…\", run = function(ctx, args) … end }", 2)
  end
  if not actions[spec.name] then order[#order + 1] = spec.name end
  actions[spec.name] = { spec = spec, plugin = plugin_of(2) }
end

local anonymous = 0
function rex.bind(key, target)
  if type(key) ~= "string" then error("rex.bind needs a key such as \"alt+cmd+g\"", 2) end
  if type(target) == "function" then
    anonymous = anonymous + 1
    local name = "__bind" .. anonymous
    actions[name] = { spec = { name = name, run = target }, plugin = plugin_of(2), hidden = true }
    order[#order + 1] = name
    target = name
  end
  binds[#binds + 1] = { key = key, action = target }
end

function rex.log(level, message)
  N.log(tostring(level), tostring(message))
end

function rex.json.encode(value)
  local ok, r = pcall(N.json_encode, value)
  if ok then return r end
  return nil, tostring(r)
end

function rex.json.decode(text)
  local ok, r = pcall(N.json_decode, text)
  if ok then return r end
  return nil, tostring(r)
end

-- Asks the app; returns the answer, or nil and the reason.
local function host(kind, params)
  local r = N.host(kind, params or {})
  if r.error ~= nil then return nil, r.error end
  return r.value
end

function rex.ui.pick(opts)
  local value, why = host("pick", opts)
  if value == nil then return nil, why or "cancelled" end
  return value
end

function rex.ui.input(opts)
  local value, why = host("input", opts)
  if value == nil then return nil, why or "cancelled" end
  return value
end

function rex.session.new_window(opts) return host("new_window", opts) end
function rex.session.new_split(opts) return host("new_split", opts) end
function rex.session.list_blocks(opts) return host("list_blocks", opts) end

function rex.layout.block(opts)
  local block = { type = "block" }
  for k, v in pairs(opts or {}) do block[k] = v end
  return block
end

local function exec(argv, opts)
  local ok, r = pcall(N.exec, argv, opts or {})
  if not ok then return nil, tostring(r) end
  return r
end

-- rex.exec(argv, opts) waits; rex.exec.start(argv, opts) returns a handle
-- whose :wait() gives the same answer (Nex runs it right away).
rex.exec = setmetatable({
  start = function(argv, opts)
    local r, err = exec(argv, opts)
    return { wait = function() return r, err end }
  end,
}, {
  __call = function(_, argv, opts) return exec(argv, opts) end,
})

local calls = {
  ["session.list"] = "list_sessions",
  ["session.describe_block"] = "describe_block",
  ["session.view"] = "session_view",
  ["session.select"] = "select",
  ["client.list"] = "client_list",
  ["client.perform"] = "client_perform",
  ["session.list_blocks"] = "list_blocks",
  ["session.new_split"] = "new_split",
  ["session.new_window"] = "new_window",
  ["session.focus_block"] = "focus_block",
  ["block.close"] = "block_close",
  ["block.method"] = "block_method",
}

function rex.call(method, params)
  -- A script reaches every session already.
  if method == "session.attach" or method == "session.detach" then return {} end
  local kind = calls[method]
  if not kind then return nil, "Nex does not support " .. tostring(method) .. " yet" end
  return host(kind, params)
end

-- rex.on(event, fn): fn(ctx, event) for the events Nex sends
-- (terminal.process_changed, terminal.title_changed, terminal.pwd_changed,
-- session_created, client_changed). Returns a handle with cancel().
local handlers = {}

function rex.on(event, fn)
  if type(event) ~= "string" or type(fn) ~= "function" then
    error("rex.on needs an event name and a function", 2)
  end
  if __nex_subscribe then __nex_subscribe() end
  local h = { fn = fn }
  handlers[event] = handlers[event] or {}
  table.insert(handlers[event], h)
  return { cancel = function() h.dead = true end }
end

function __nex_event(name, ctx, data)
  local list = handlers[name]
  if not list then return end
  for i = #list, 1, -1 do
    if list[i].dead then table.remove(list, i) end
  end
  for _, h in ipairs({ unpack(list) }) do
    local ok, err = pcall(h.fn, ctx or {}, data or {})
    if not ok then
      if err == "__nex_stop__" then error(err, 0) end
      rex.log("error", name .. " handler: " .. tostring(err))
    end
  end
end

local function listening()
  for _, list in pairs(handlers) do
    for _, h in ipairs(list) do
      if not h.dead then return true end
    end
  end
  return false
end

-- rex.invoke runs an action here, or (in a script, which has none of
-- init.lua's) the app's.
function rex.invoke(name, args)
  local a = actions[name]
  if a then
    local ok, r = pcall(a.spec.run, { session_id = rex.session_id, block_id = rex.block_id, origin = "invoke" }, args or {})
    if ok then return r end
    return nil, tostring(r)
  end
  if not rex.args then return nil, "There is no action named " .. tostring(name) end
  local r = N.invoke(tostring(name), { session_id = rex.session_id, block_id = rex.block_id, origin = "invoke" }, args or {})
  if r.error ~= nil then return nil, r.error end
  return r.value
end

-- Scripts run with `rex do`: rex.args is set for them, and only they have
-- timers, sleep and stop, as in Rex.
local timers = {}

local function timer(seconds, fn, every)
  if type(seconds) ~= "number" or type(fn) ~= "function" then
    error("needs a number of seconds and a function", 3)
  end
  local t = { at = N.now() + seconds, fn = fn, every = every and math.max(seconds, 0.01) or nil }
  timers[#timers + 1] = t
  return { cancel = function() t.dead = true end }
end

function __nex_script(args, block_id)
  rex.args = args or {}
  rex.block_id = block_id
  rex.after = function(seconds, fn) return timer(seconds, fn, false) end
  rex.every = function(seconds, fn) return timer(seconds, fn, true) end
  rex.sleep = function(seconds) N.sleep(tonumber(seconds) or 0) end
  rex.stop = function(code)
    __nex_stopped = math.floor(tonumber(code) or 0)
    error("__nex_stop__", 0)
  end
  -- rex.wait(event[, filter][, timeout]): the next such event whose
  -- fields match filter's, or nil, "timeout".
  rex.wait = function(event, filter, timeout)
    if type(filter) == "number" then filter, timeout = nil, filter end
    local got
    local h = rex.on(event, function(ctx, ev)
      if got then return end
      for k, v in pairs(filter or {}) do
        -- Ids are text; a filter may give them as numbers.
        local want = tostring(v)
        if tostring(ev[k]) ~= want and tostring(ctx[k]) ~= want then return end
      end
      got = ev
    end)
    local deadline = type(timeout) == "number" and N.now() + timeout or nil
    while not got do
      if __nex_alive and not __nex_alive() then break end
      if deadline and N.now() >= deadline then break end
      __nex_poll(0.02)
    end
    h.cancel()
    if got then return got end
    return nil, "timeout"
  end
end

-- After the script's body: runs its timers, soonest first, until none is left.
function __nex_loop()
  while true do
    local soonest
    for i = #timers, 1, -1 do
      local t = timers[i]
      if t.dead then
        table.remove(timers, i)
      elseif not soonest or t.at < soonest.at then
        soonest = t
      end
    end
    if __nex_alive and not __nex_alive() then return end
    -- A script with handlers runs until it is stopped.
    if not soonest and not listening() then return end
    local wait = soonest and soonest.at - N.now() or 0.05
    if wait > 0 then __nex_poll(math.min(wait, 0.05)) end
    if soonest and soonest.at <= N.now() then
      if soonest.every then soonest.at = soonest.at + soonest.every else soonest.dead = true end
      soonest.fn()
    end
  end
end

function __nex_run(name, ctx, args)
  local a = actions[name]
  if not a then error("There is no action named " .. tostring(name), 0) end
  return a.spec.run(ctx or {}, args or {})
end

function __nex_state()
  local list = {}
  for _, name in ipairs(order) do
    local a = actions[name]
    local s = a.spec
    list[#list + 1] = {
      name = name,
      title = s.title or name,
      description = s.description,
      category = s.category,
      keywords = s.keywords,
      plugin = a.plugin,
      hidden = a.hidden or false,
    }
  end
  return { actions = list, binds = binds }
end
