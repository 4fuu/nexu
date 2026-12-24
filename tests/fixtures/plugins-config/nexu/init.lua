-- A Rex-style config for tests/plugins.test.tsx and tests/plugins-panes.test.tsx.
rex.action{
  name = "hello",
  title = "Hello: Pick a Fruit",
  run = function()
    local choice, why = rex.ui.pick{ title = "Pick a fruit", items = { { id = "apple", title = "Apple" }, { id = "pear", title = "Pear" } } }
    error("picked " .. tostring(choice or why), 0)
  end,
}

rex.action{
  name = "rotate",
  title = "Test Rotate Split",
  run = function(ctx)
    local view = assert(rex.session.view{})
    local outer = view.windows[1].layers[1].layout.split
    local pair = outer.after.split
    assert(outer.before.block_id == tostring(ctx.block_id))
    local function place(anchor, pane, direction, ratio)
      local _, err = rex.session.move_block{
        anchor_block_id = anchor.block_id, block_id = pane.block_id,
        side = "after", direction = direction, ratio = ratio,
      }
      assert(not err, err)
    end
    local axis = outer.direction == "horizontal" and "vertical" or "horizontal"
    place(outer.before, pair.before, axis, outer.ratio)
    place(pair.before, pair.after, pair.direction, pair.ratio)
  end,
}

rex.action{
  name = "rotate_mirror",
  title = "Test Rotate Split Mirror",
  run = function(ctx)
    local view = assert(rex.session.view{})
    local outer = view.windows[1].layers[1].layout.split
    local pair = outer.before.split
    assert(outer.after.block_id == tostring(ctx.block_id))
    local function place(anchor, pane, side, direction, ratio)
      local _, err = rex.session.move_block{
        anchor_block_id = anchor.block_id, block_id = pane.block_id,
        side = side, direction = direction, ratio = ratio,
      }
      assert(not err, err)
    end
    local axis = outer.direction == "horizontal" and "vertical" or "horizontal"
    place(outer.after, pair.before, "before", axis, outer.ratio)
    place(pair.before, pair.after, "after", pair.direction, pair.ratio)
  end,
}
