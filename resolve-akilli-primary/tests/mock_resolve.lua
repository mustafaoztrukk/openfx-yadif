-- A stand-in for the parts of the DaVinci Resolve scripting API that Akilli
-- Primary uses, so the scripts can be run without Resolve.
--
-- Each timeline item holds one picture as the grading node sees it. A still
-- export applies the node's CDL, then the item's "pipeline" (whatever sits
-- after the node: nothing, a contrast LUT, a log-to-display transform ...).
local Mock = {}

local floor = math.floor

local function read_ppm16(path)
  local f = assert(io.open(path, "rb"), "cannot open " .. path)
  local d = f:read("*a")
  f:close()
  local w, h, maxv, pos = d:match("^P6%s+(%d+)%s+(%d+)%s+(%d+)%s()")
  w, h, maxv = tonumber(w), tonumber(h), tonumber(maxv)
  assert(maxv == 65535, "mock expects 16 bit PPM")
  local R, G, B = {}, {}, {}
  local o = pos
  for i = 1, w * h do
    local a, b, c, e, g, k = d:byte(o, o + 5)
    R[i], G[i], B[i] = (a * 256 + b) / 65535, (c * 256 + e) / 65535, (g * 256 + k) / 65535
    o = o + 6
  end
  return { w = w, h = h, R = R, G = G, B = B }
end
Mock.read_ppm16 = read_ppm16

local LOG_A, LOG_B, LOG_C = 0.4375, 20.0, 0.09
local PIPELINES = {
  none = function(v) return v end,
  scurve = function(v)
    if v <= 0 then return 0 elseif v >= 1 then return 1 end
    local a, b = v ^ 1.5, (1 - v) ^ 1.5
    return a / (a + b)
  end,
  linear = function(v)
    if v <= 0 then return 0 end
    return v ^ (1 / 2.4)
  end,
  log = function(v)
    local lin = (10 ^ ((v - LOG_C) / LOG_A) - 1) / LOG_B
    if lin <= 0 then return 0 end
    local t = lin * 1.2 / (1 + lin * 0.2)
    return t ^ (1 / 2.4)
  end,
}

-- ASC CDL: out = clamp(in * slope + offset) ^ power per channel, then saturation
-- around Rec.709 luma; after that the item's pipeline.
local function render(item)
  local img, cdl, pipe = item.image, item.cdl, PIPELINES[item.pipeline]
  local w, h = img.w, img.h
  local bar = item.bars and floor(h * 0.13) or 0
  local out = { w = w, h = h + 2 * bar, R = {}, G = {}, B = {} }
  local n0 = bar * w
  for i = 1, n0 do out.R[i], out.G[i], out.B[i] = 0, 0, 0 end
  local s, o, p, sat = cdl.s, cdl.o, cdl.p, cdl.sat or 1
  local function sop(v, c)
    v = v * s[c] + o[c]
    if v < 0 then v = 0 end
    return v ^ p[c]
  end
  local function show(v)
    v = pipe(v)
    if v < 0 then return 0 elseif v > 1 then return 1 end
    return v
  end
  for i = 1, w * h do
    local r, g, b = sop(img.R[i], 1), sop(img.G[i], 2), sop(img.B[i], 3)
    local y = 0.2126 * r + 0.7152 * g + 0.0722 * b
    out.R[n0 + i], out.G[n0 + i], out.B[n0 + i] = show(y + sat * (r - y)), show(y + sat * (g - y)), show(y + sat * (b - y))
  end
  for i = n0 + w * h + 1, n0 * 2 + w * h do out.R[i], out.G[i], out.B[i] = 0, 0, 0 end
  return out
end
Mock.render = render

local function le32(v) return string.char(v % 256, floor(v / 256) % 256, floor(v / 65536) % 256, floor(v / 16777216) % 256) end

local WRITERS = {}
function WRITERS.ppm(f, im)
  f:write(string.format("P6\n# mock\n%d %d\n255\n", im.w, im.h))
  local row = {}
  for y = 0, im.h - 1 do
    for x = 1, im.w do
      local i = y * im.w + x
      row[x] = string.char(floor(im.R[i] * 255 + 0.5), floor(im.G[i] * 255 + 0.5), floor(im.B[i] * 255 + 0.5))
    end
    f:write(table.concat(row))
  end
end
function WRITERS.ppm16(f, im)
  f:write(string.format("P6\n%d %d\n65535\n", im.w, im.h))
  local row = {}
  for y = 0, im.h - 1 do
    for x = 1, im.w do
      local i = y * im.w + x
      local r, g, b = floor(im.R[i] * 65535 + 0.5), floor(im.G[i] * 65535 + 0.5), floor(im.B[i] * 65535 + 0.5)
      row[x] = string.char(floor(r / 256), r % 256, floor(g / 256), g % 256, floor(b / 256), b % 256)
    end
    f:write(table.concat(row))
  end
end
function WRITERS.bmp(f, im)
  local stride = floor((im.w * 24 + 31) / 32) * 4
  local size = 54 + stride * im.h
  f:write("BM", le32(size), le32(0), le32(54), le32(40), le32(im.w), le32(im.h),
    string.char(1, 0, 24, 0), le32(0), le32(stride * im.h), le32(2835), le32(2835), le32(0), le32(0))
  local pad = string.rep("\0", stride - im.w * 3)
  local row = {}
  for y = im.h - 1, 0, -1 do
    for x = 1, im.w do
      local i = y * im.w + x
      row[x] = string.char(floor(im.B[i] * 255 + 0.5), floor(im.G[i] * 255 + 0.5), floor(im.R[i] * 255 + 0.5))
    end
    f:write(table.concat(row), pad)
  end
end

local function tc_to_frame(tc, fps, drop)
  local hh, mm, ss, ff = tc:match("^(%d+):(%d+):(%d+)[:;](%d+)$")
  if not hh then return nil end
  hh, mm, ss, ff = tonumber(hh), tonumber(mm), tonumber(ss), tonumber(ff)
  local base = floor(fps + 0.5)
  local frame = ((hh * 60 + mm) * 60 + ss) * base + ff
  if drop then
    local df = base / 15
    local total_min = hh * 60 + mm
    frame = frame - df * (total_min - floor(total_min / 10))
  end
  return frame
end
Mock.tc_to_frame = tc_to_frame

-- opts: fps, drop, start_frame, formats (allowed still extensions, with
-- "ppm16" meaning .ppm files are written 16 bit), stale_first (ignore the
-- first N SetCDL calls of each item when rendering, to mimic a lagging viewer)
function Mock.new(opts)
  local st = {
    fps = opts.fps or 24, drop = opts.drop or false,
    start = opts.start_frame or 86400, tracks = {}, page = "edit",
    formats = opts.formats or { ppm = "ppm", bmp = "bmp" }, exports = 0, log = {},
  }
  st.playhead = st.start

  local Item = {}
  Item.__index = Item
  function Item:GetName() return self.name end
  function Item:GetStart() return self.start end
  function Item:GetEnd() return self.start + self.dur end
  function Item:GetDuration() return self.dur end
  function Item:GetMediaPoolItem() return self.media and {} or nil end
  function Item:SetCDL(t)
    if self.locked or tostring(t.NodeIndex) ~= tostring(self.node or 1) then return false end
    local function three(s)
      local a, b, c = s:match("^(%S+) (%S+) (%S+)$")
      return { tonumber(a), tonumber(b), tonumber(c) }
    end
    self.cdl = { s = three(t.Slope), o = three(t.Offset), p = three(t.Power), sat = tonumber(t.Saturation) }
    self.cdl_calls = self.cdl_calls + 1
    return true
  end
  function Item:AddVersion(name, kind)
    if self.versions[name] then return false end
    self.versions[name] = true
    self.version_order[#self.version_order + 1] = name
    return true
  end

  local function item_at(frame)
    for tr = #st.tracks, 1, -1 do
      for _, it in ipairs(st.tracks[tr]) do
        if frame >= it.start and frame < it.start + it.dur then return it end
      end
    end
    return nil
  end

  local timeline = {}
  function timeline:GetName() return "Mock Timeline" end
  function timeline:GetTrackCount(kind) return kind == "video" and #st.tracks or 0 end
  function timeline:GetItemListInTrack(kind, idx) return st.tracks[idx] end
  function timeline:GetSetting(name)
    if name == "timelineFrameRate" then return tostring(st.fps) end
    if name == "timelineDropFrameTimecode" then return st.drop and "1" or "0" end
    return ""
  end
  function timeline:GetCurrentVideoItem() return item_at(st.playhead) end
  function timeline:GetCurrentTimecode() return st.playhead_tc or "01:00:00:00" end
  function timeline:SetCurrentTimecode(tc)
    local f = tc_to_frame(tc, st.fps, st.drop)
    if not f then return false end
    st.playhead, st.playhead_tc = f, tc
    st.log[#st.log + 1] = tc
    return true
  end

  local project = {}
  function project:GetCurrentTimeline() return timeline end
  function project:ExportCurrentFrameAsStill(path)
    local ext = path:match("%.(%w+)$")
    local kind = st.formats[ext]
    if not kind or st.page ~= "color" then return false end
    local it = item_at(st.playhead)
    if not it then return false end
    local shown = it
    if it.stale_first and it.exports_seen < it.stale_first then
      shown = setmetatable({ cdl = { s = { 1, 1, 1 }, o = { 0, 0, 0 }, p = { 1, 1, 1 } } }, { __index = it })
    end
    it.exports_seen = it.exports_seen + 1
    local f = assert(io.open(path, "wb"))
    WRITERS[kind](f, render(shown))
    f:close()
    st.exports = st.exports + 1
    return true
  end

  local resolve = {}
  function resolve:GetProjectManager()
    return { GetCurrentProject = function() return project end }
  end
  function resolve:GetCurrentPage() return st.page end
  function resolve:OpenPage(p) st.page = p; return true end

  function st.add_item(track, t)
    st.tracks[track] = st.tracks[track] or {}
    local it = setmetatable(t, Item)
    it.cdl = { s = { 1, 1, 1 }, o = { 0, 0, 0 }, p = { 1, 1, 1 } }
    it.cdl_calls, it.exports_seen = 0, 0
    it.versions, it.version_order = {}, {}
    if it.media == nil then it.media = true end
    table.insert(st.tracks[track], it)
    return it
  end

  return resolve, st
end

return Mock
