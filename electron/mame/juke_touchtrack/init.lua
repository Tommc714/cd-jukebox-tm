local exports = {
  name = 'juke_touchtrack',
  version = '1.0.0',
  description = 'Swipe-only virtual trackball for CD Jukebox',
  license = 'MIT',
  author = { name = 'cd-jukebox' }
}

local plugin = exports
local reset_subscription, frame_subscription
local xfield, yfield
local last_seq = 0
local last_tx, last_ty = 0, 0
local posx, posy = 0, 0
local leftover_x, leftover_y = 0, 0
local MAX_STEP = 80

local function state_path()
  local temp = os.getenv('TEMP') or os.getenv('TMP') or '.'
  return temp .. '\\cd-jukebox-trackball.txt'
end

local function wrap8(value)
  local n = math.floor(value) % 256
  if n < 0 then n = n + 256 end
  return n
end

local function find_track_fields()
  xfield, yfield = nil, nil
  local machine = manager.machine
  if not machine or not machine.ioport then return end

  for tag, port in pairs(machine.ioport.ports) do
    local tag_l = string.lower(tostring(tag))
    for name, field in pairs(port.fields) do
      if field.is_analog then
        local n = string.lower(tostring(name or ''))
        local is_track = n:find('track', 1, true) or tag_l:find('track', 1, true)
        if is_track and not n:find('gun', 1, true) then
          if n:find('y', 1, true) or tag_l:find('tracky', 1, true) then
            yfield = field
          elseif n:find('x', 1, true) or tag_l:find('trackx', 1, true) then
            xfield = field
          end
        end
      end
    end
  end
end

local function take_step(amount)
  local step = amount
  if step > MAX_STEP then
    step = MAX_STEP
  elseif step < -MAX_STEP then
    step = -MAX_STEP
  end
  return step, amount - step
end

local function read_state()
  local file = io.open(state_path(), 'r')
  if not file then return end
  local line = file:read('*l')
  file:close()
  if not line then return end

  local seq, tx, ty = line:match('^(%-?%d+)%s+(%-?%d+)%s+(%-?%d+)')
  seq = tonumber(seq)
  tx = tonumber(tx)
  ty = tonumber(ty)
  if not seq or seq == last_seq then return end
  leftover_x = leftover_x + (tx - last_tx)
  leftover_y = leftover_y + (ty - last_ty)
  last_seq, last_tx, last_ty = seq, tx, ty
end

local function apply_motion()
  local sx
  local sy
  sx, leftover_x = take_step(leftover_x)
  sy, leftover_y = take_step(leftover_y)
  if sx == 0 and sy == 0 then return end

  posx = wrap8(posx + sx)
  posy = wrap8(posy + sy)
  if xfield then pcall(function() xfield:set_value(posx) end) end
  if yfield then pcall(function() yfield:set_value(posy) end) end
end

function plugin.startplugin()
  reset_subscription = emu.add_machine_reset_notifier(function()
    xfield, yfield = nil, nil
    last_seq = 0
    last_tx, last_ty = 0, 0
    posx, posy = 0, 0
    leftover_x, leftover_y = 0, 0
    find_track_fields()
  end)

  frame_subscription = emu.add_machine_frame_notifier(function()
    if not xfield and not yfield then
      find_track_fields()
    end
    if xfield or yfield then
      read_state()
      apply_motion()
    end
  end)
end

return exports
