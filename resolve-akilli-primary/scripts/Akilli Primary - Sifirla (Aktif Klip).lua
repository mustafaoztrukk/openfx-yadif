-- Akilli Primary: playhead altindaki klipte node'un Slope/Offset/Power degerlerini sifirlar.
-- Workspace > Scripts menusunden calistirilir. Ayarlar: akilli_primary.core dosyasinin basinda.
local MOD = "sifirla"
local CORE = "akilli_primary.core"

local function find_core()
  local dirs = {}
  local src = debug and debug.getinfo and debug.getinfo(1, "S").source or ""
  local here = src:match("^@(.*[/\\])")
  if here then dirs[#dirs + 1] = here end
  local sub = "Blackmagic Design/DaVinci Resolve/Fusion/Scripts/Utility/"
  local home = os.getenv("HOME")
  if home then
    dirs[#dirs + 1] = home .. "/Library/Application Support/" .. sub
    dirs[#dirs + 1] = home .. "/.local/share/DaVinciResolve/Fusion/Scripts/Utility/"
  end
  dirs[#dirs + 1] = "/Library/Application Support/" .. sub
  local appdata = os.getenv("APPDATA")
  if appdata then
    dirs[#dirs + 1] = appdata .. "\\Blackmagic Design\\DaVinci Resolve\\Support\\Fusion\\Scripts\\Utility\\"
  end
  for _, dir in ipairs(dirs) do
    local f = io.open(dir .. CORE, "rb")
    if f then
      f:close()
      return dir .. CORE
    end
  end
  return nil
end

local path = find_core()
if not path then
  print("[Akilli Primary] " .. CORE .. " bulunamadi. Bu script ile ayni klasorde olmali.")
else
  dofile(path).run(MOD)
end
