-- Runs "Akilli Primary - Tum Timeline" against the mock Resolve.
-- usage: luajit run_cases.lua CASE_DIR [format]
local here = (arg[0]:match("^(.*[/\\])") or "./")
local Mock = dofile(here .. "mock_resolve.lua")
local dir = arg[1]:gsub("/*$", "/")
local fmt = arg[2] or "ppm"

local formats = { ppm = "ppm", bmp = "bmp" }
if fmt == "bmp" then formats = { bmp = "bmp" } elseif fmt == "ppm16" then formats = { ppm = "ppm16" } end
local rv, st = Mock.new({ formats = formats })
resolve = rv

local items, frame = {}, st.start
for line in io.lines(dir .. "cases.txt") do
  local name, pipe, bars = line:match("^(%S+) (%S+) (%d)")
  if not arg[3] or name:find(arg[3]) then
  local it = st.add_item(1, {
    name = name, start = frame, dur = 48, pipeline = pipe, bars = bars == "1",
    image = Mock.read_ppm16(dir .. name .. ".work.ppm"),
  })
  items[#items + 1] = it
  frame = frame + 48
  end
end

local function dump(it, suffix)
  local f = assert(io.open(dir .. it.name .. suffix, "wb"))
  local im = Mock.render(setmetatable({ bars = false }, { __index = it }))
  f:write(string.format("P6\n%d %d\n65535\n", im.w, im.h))
  local row = {}
  for y = 0, im.h - 1 do
    for x = 1, im.w do
      local i = y * im.w + x
      local r, g, b = math.floor(im.R[i] * 65535 + 0.5), math.floor(im.G[i] * 65535 + 0.5), math.floor(im.B[i] * 65535 + 0.5)
      row[x] = string.char(math.floor(r / 256), r % 256, math.floor(g / 256), g % 256, math.floor(b / 256), b % 256)
    end
    f:write(table.concat(row))
  end
  f:close()
end

for _, it in ipairs(items) do dump(it, ".before.ppm") end
local t0 = os.clock()
dofile(here .. "../scripts/Akilli Primary - Tum Timeline.lua")
print(string.format("-- %d exports, %.1f s", st.exports, os.clock() - t0))
for _, it in ipairs(items) do
  dump(it, ".after.ppm")
  print(string.format("%-20s exports=%d versions=%d", it.name, it.exports_seen, #it.version_order))
end
