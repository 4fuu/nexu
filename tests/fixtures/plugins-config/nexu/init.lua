-- A Rex-style config for tests/plugins.test.tsx and tests/plugins-panes.test.tsx.
rex.action{
  name = "hello",
  title = "Hello: Pick a Fruit",
  run = function()
    local choice, why = rex.ui.pick{ title = "Pick a fruit", items = { { id = "apple", title = "Apple" }, { id = "pear", title = "Pear" } } }
    error("picked " .. tostring(choice or why), 0)
  end,
}

local function first_block(node)
  while node.split do
    node = node.split.before
  end
  return node.block_id
end

local function parent_split(node, block_id)
  local split = node and node.split
  if not split then return nil end
  if split.before.block_id == block_id then return split, "before" end
  if split.after.block_id == block_id then return split, "after" end
  local found, side = parent_split(split.before, block_id)
  if found then return found, side end
  return parent_split(split.after, block_id)
end

local function rebuild(node, anchor, moves)
  local split = node.split
  if not split then return end
  local after_first = first_block(split.after)
  moves[#moves + 1] = {
    block_id = after_first,
    anchor_block_id = anchor,
    direction = split.direction == "vertical" and "vertical" or "horizontal",
    side = "after",
    ratio = split.ratio,
  }
  rebuild(split.before, anchor, moves)
  rebuild(split.after, after_first, moves)
end

-- panes.rex's rotate: the single-block side stays, the other side's blocks move around it.
rex.action{
  name = "rotate",
  title = "Test Rotate Split",
  run = function(ctx)
    local view, why = rex.session.view{}
    if not view then error(why, 0) end
    local block = tostring(ctx.block_id)
    local split, side
    for _, window in ipairs(view.windows or {}) do
      for _, layer in ipairs(window.layers or {}) do
        split, side = parent_split(layer.layout, block)
        if split then break end
      end
      if split then break end
    end
    if not split then error("Nothing to rotate: that pane isn't in a split", 0) end
    local anchor = split[side].block_id
    local other = side == "before" and split.after or split.before
    local first = first_block(other)
    local moves = {{
      block_id = first,
      anchor_block_id = anchor,
      direction = split.direction == "vertical" and "horizontal" or "vertical",
      side = side == "before" and "after" or "before",
      ratio = split.ratio,
    }}
    rebuild(other, first, moves)
    for _, move in ipairs(moves) do
      local _, err = rex.session.move_block(move)
      if err ~= nil then error("Could not rotate the split: " .. tostring(err), 0) end
    end
  end,
}
