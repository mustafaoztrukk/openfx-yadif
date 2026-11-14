-- Behaviour checks for the Akilli Primary scripts against the mock Resolve.
-- usage: luajit run_scenarios.lua CASE_DIR FORMAT_DIR
local here = (arg[0]:match("^(.*[/\\])") or "./")
local Mock = dofile(here .. "mock_resolve.lua")
local cases, formats = arg[1]:gsub("/*$", "/"), arg[2]:gsub("/*$", "/")
local scripts = here .. "../scripts/"

local failures, checks = 0, 0
local function check(cond, what)
  checks = checks + 1
  if not cond then
    failures = failures + 1
    print("FAIL: " .. what)
  end
end

local real_print, log = print, {}
local function quiet(fn)
  log = {}
  print = function(...) log[#log + 1] = table.concat({ ... }, " ") end
  local ok, err = pcall(fn)
  print = real_print
  if not ok then failures = failures + 1; real_print("FAIL: script raised: " .. tostring(err)) end
  return table.concat(log, "\n")
end

local images = {}
local function image(name)
  images[name] = images[name] or Mock.read_ppm16(cases .. name .. ".work.ppm")
  return images[name]
end
local function new(opts)
  local rv, st = Mock.new(opts or {})
  resolve = rv
  return st
end
local function identity(it)
  return it.cdl.s[1] == 1 and it.cdl.s[2] == 1 and it.cdl.o[1] == 0 and it.cdl.p[1] == 1
end
local function run(name) return quiet(function() dofile(scripts .. name) end) end

-- 1. still readers against files written by other software ------------------
do
  local core = dofile(scripts .. "akilli_primary.core")
  local f = assert(io.open(formats .. "expected.txt"))
  local w, h = f:read("*l"):match("(%d+) (%d+)")
  local expect = {}
  for line in f:lines() do
    local x, y, r, g, b = line:match("(%d+) (%d+) (%S+) (%S+) (%S+)")
    expect[#expect + 1] = { tonumber(x), tonumber(y), tonumber(r), tonumber(g), tonumber(b) }
  end
  f:close()
  local tol = { ["pil8.ppm"] = 0.003, ["raw16.ppm"] = 1e-4, ["pil24.bmp"] = 0.003, ["pil32.bmp"] = 0.003,
    ["pil8.tif"] = 0.003, ["tf16le.tif"] = 1e-4, ["tf16be.tif"] = 1e-4,
    ["ff10.dpx"] = 0.0015, ["ff8.dpx"] = 0.0045, ["ff16.dpx"] = 1e-4, ["ff12.dpx"] = 0.0005 }
  for name, t in pairs(tol) do
    local img, err = core._read_image(formats .. name)
    check(img ~= nil, name .. " could not be read: " .. tostring(err))
    if img then
      check(img.w == tonumber(w) and img.h == tonumber(h), name .. " size")
      local worst = 0
      for _, e in ipairs(expect) do
        local r, g, b = img.get(e[1], e[2])
        worst = math.max(worst, math.abs(r - e[3]), math.abs(g - e[4]), math.abs(b - e[5]))
      end
      check(worst <= t, string.format("%s pixel values off by %.5f", name, worst))
    end
  end
  check(core._read_image(formats .. "pil8lzw.tif") == nil, "compressed TIFF must be refused")

  -- 2. frame -> timecode, checked against the mock's independent timecode -> frame
  for _, cfg in ipairs({ { 24, false }, { 23.976, false }, { 25, false }, { 29.97, true }, { 59.94, true }, { 30, false } }) do
    local fps, drop = cfg[1], cfg[2]
    local bad = 0
    for frame = 0, 400000, 137 do
      if Mock.tc_to_frame(core._frame_to_tc(frame, fps, drop), fps, drop) ~= frame then bad = bad + 1 end
    end
    for frame = 107880, 107900 do     -- around 01:00:00;00 at 29.97 DF
      if Mock.tc_to_frame(core._frame_to_tc(frame, fps, drop), fps, drop) ~= frame then bad = bad + 1 end
    end
    check(bad == 0, string.format("timecode round trip at %s fps%s: %d wrong", fps, drop and " DF" or "", bad))
  end
  check(core._frame_to_tc(107892, 29.97, true) == "01:00:00;00", "29.97 DF 01:00:00;00")
  check(core._frame_to_tc(86400, 24, false) == "01:00:00:00", "24 fps 01:00:00:00")
end

-- 3. whole timeline: tracks, skipped items, locked items, versions, playhead ---
do
  local st = new({ fps = 29.97, drop = true, start_frame = 107892 })
  local a = st.add_item(1, { name = "A", start = 107892, dur = 60, pipeline = "none", image = image("chart_warm_under") })
  local b = st.add_item(1, { name = "B covered", start = 107952, dur = 60, pipeline = "none", image = image("chart_cool_flat") })
  local c = st.add_item(1, { name = "C title", start = 108012, dur = 60, pipeline = "none", image = image("chart_cool_flat"), media = false })
  local d = st.add_item(1, { name = "D locked", start = 108072, dur = 60, pipeline = "none", image = image("chart_cool_flat"), locked = true })
  local e = st.add_item(1, { name = "E", start = 108132, dur = 60, pipeline = "log", image = image("chart_green_log") })
  local top = st.add_item(2, { name = "TOP", start = 107952, dur = 60, pipeline = "none", image = image("astro_warm_under") })
  resolve:GetProjectManager():GetCurrentProject():GetCurrentTimeline():SetCurrentTimecode("01:00:03;10")
  local out = run("Akilli Primary - Tum Timeline.lua")
  check(not identity(a) and not identity(e) and not identity(top), "A, E and TOP must be corrected")
  check(identity(b) and b.cdl_calls == 0, "B is hidden under TOP and must not be touched")
  check(identity(c) and c.cdl_calls == 0, "C has no media and must not be touched")
  check(identity(d), "D is locked")
  check(out:find("B covered: ATLANDI", 1, true) and out:find("C title: ATLANDI", 1, true) and out:find("D locked: HATA", 1, true),
    "skip / error lines missing:\n" .. out)
  check(out:find("3 klip ayarlandi, 2 atlandi, 1 hata", 1, true), "summary line wrong:\n" .. out)
  check(#a.version_order == 1 and a.version_order[1] == "Akilli Primary", "backup version on first run")
  check(#b.version_order == 0, "no version for an untouched clip")
  check(st.playhead_tc == "01:00:03;10", "playhead not restored: " .. tostring(st.playhead_tc))
  check(st.page == "color", "must switch to the Color page")
  local before = { a.cdl.s[1], a.cdl.o[1], a.cdl.p[1] }
  run("Akilli Primary - Tum Timeline.lua")
  check(a.version_order[2] == "Akilli Primary 2", "second run must open a second backup version")
  check(math.abs(a.cdl.s[1] - before[1]) < 1e-3 and math.abs(a.cdl.p[1] - before[3]) < 1e-3, "second run must give the same result")
end

-- 4. current clip and reset -------------------------------------------------
do
  local st = new({})
  local a = st.add_item(1, { name = "A", start = 86400, dur = 48, pipeline = "none", image = image("chart_warm_under") })
  local b = st.add_item(1, { name = "B", start = 86448, dur = 48, pipeline = "scurve", image = image("astro_magenta_lut") })
  resolve:GetProjectManager():GetCurrentProject():GetCurrentTimeline():SetCurrentTimecode("01:00:02:05")
  st.log = {}
  local out = run("Akilli Primary - Aktif Klip.lua")
  check(identity(a) and not identity(b), "only the clip under the playhead is corrected")
  check(#st.log == 0, "current-clip mode must not move the playhead")
  check(out:find("TAMAM", 1, true), "current clip result line:\n" .. out)
  run("Akilli Primary - Sifirla (Aktif Klip).lua")
  check(identity(b), "reset must write an identity CDL")
end

-- 5. stills only available as BMP; 16 bit stills ------------------------------
for _, fmt in ipairs({ { bmp = "bmp" }, { ppm = "ppm16" } }) do
  local st = new({ formats = fmt })
  local a = st.add_item(1, { name = "A", start = 86400, dur = 48, pipeline = "none", image = image("chart_cool_flat") })
  local out = run("Akilli Primary - Tum Timeline.lua")
  check(not identity(a) and out:find("1 klip ayarlandi", 1, true), "run with " .. (fmt.bmp or fmt.ppm) .. " stills:\n" .. out)
  check(a.exports_seen == 2, "plain footage needs two exports, got " .. a.exports_seen)
end
do
  local st = new({ formats = {} })
  local a = st.add_item(1, { name = "A", start = 86400, dur = 48, pipeline = "none", image = image("chart_cool_flat") })
  local out = run("Akilli Primary - Tum Timeline.lua")
  check(identity(a) and out:find("HATA", 1, true), "no usable still format must be reported:\n" .. out)
end

-- 6. viewer lagging behind the node, and a node that has no effect -----------
do
  local st = new({})
  local a = st.add_item(1, { name = "A", start = 86400, dur = 48, pipeline = "none", image = image("chart_cool_flat"), stale_first = 2 })
  local out = run("Akilli Primary - Tum Timeline.lua")
  check(not identity(a) and out:find("1 klip ayarlandi", 1, true), "one stale export must be survived:\n" .. out)
  st = new({})
  a = st.add_item(1, { name = "A", start = 86400, dur = 48, pipeline = "none", image = image("chart_cool_flat"), stale_first = 99 })
  out = run("Akilli Primary - Tum Timeline.lua")
  check(identity(a) and out:find("goruntuyu degistirmiyor", 1, true), "a dead node must be reported and left reset:\n" .. out)
end

-- 7. several sample frames per clip, other node, strengths at zero ------------
do
  local st = new({})
  local a = st.add_item(1, { name = "A", start = 86400, dur = 100, pipeline = "none", image = image("chart_warm_under"), node = 2 })
  local core = dofile(scripts .. "akilli_primary.core")
  core.AYAR.ornek_kareler = { 0.2, 0.5, 0.8 }
  core.AYAR.node = 2
  core.AYAR.yedek_versiyon = false
  local out = quiet(function() core.run("timeline") end)
  check(not identity(a) and a.exports_seen == 6, "three frames, two rounds = 6 exports, got " .. a.exports_seen)
  check(#a.version_order == 0, "yedek_versiyon = false must not open a version")
  check(st.log[1] == "01:00:00:20" and st.log[2] == "01:00:00:20" and st.log[3] == "01:00:02:02" and st.log[4] == "01:00:03:08",
    "sample frame timecodes: " .. table.concat(st.log, " "))

  st = new({})
  a = st.add_item(1, { name = "A", start = 86400, dur = 48, pipeline = "none", image = image("chart_warm_under") })
  core = dofile(scripts .. "akilli_primary.core")
  core.AYAR.wb_gucu = 0
  quiet(function() core.run("timeline") end)
  check(math.abs(a.cdl.s[1] - a.cdl.s[3]) < 1e-4 and math.abs(a.cdl.o[1] - a.cdl.o[3]) < 1e-4,
    "wb_gucu = 0 must give the same slope and offset on R, G and B")
end

print(string.format("%d checks, %d failed", checks, failures))
os.exit(failures == 0 and 0 or 1)
