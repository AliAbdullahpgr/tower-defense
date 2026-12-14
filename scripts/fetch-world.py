"""Fetch the exact KayKit inputs used by the environment atlas."""
import concurrent.futures, pathlib, urllib.request, time, sys
root=pathlib.Path(sys.argv[1])
root.mkdir(parents=True,exist_ok=True)
repo="https://raw.githubusercontent.com/KayKit-Game-Assets/KayKit-Medieval-Hexagon-Pack-1.0/84fa4e91af6a88989be7c99e0891cede11f2ca38/"
assets={
 "buildings/blue":"building_castle_blue building_windmill_blue building_home_A_blue building_well_blue",
 "buildings/neutral":"building_destroyed building_grain fence_wood_straight",
 "decoration/nature":"tree_single_A tree_single_B trees_B_small rock_single_B rock_single_D mountain_A_grass_trees waterlily_A waterplant_A",
 "decoration/props":"crate_A_big tent barrel flag_red flag_blue resource_lumber target wheelbarrow"
}
def download(path):
    dest=root/path.split("/")[-1]
    if dest.is_file():return
    for i in range(4):
        try:
            with urllib.request.urlopen(repo+path,timeout=25) as res:data=res.read()
            dest.write_bytes(data)
            return
        except Exception:
            if i==3:raise
            time.sleep(1+i)
files=["LICENSE.txt","addons/kaykit_medieval_hexagon_pack/Assets/gltf/buildings/blue/hexagons_medieval.png"]
for folder,keys in assets.items():
    for key in keys.split():
        for ext in (".gltf",".bin"):
            files.append("addons/kaykit_medieval_hexagon_pack/Assets/gltf/"+folder+"/"+key+ext)
with concurrent.futures.ThreadPoolExecutor(6) as pool:list(pool.map(download,files))
