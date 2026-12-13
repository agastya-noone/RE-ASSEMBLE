# RE:ASSEMBLE External 3D Model Assets

No external model files are currently included in this repository. Place professionally modelled `.glb` PBR assets in the exact paths below when acquired.
When a file is present and valid, `AssetManager` automatically loads it, fits its scale/grounding to the landmark footprint, enables shadows, and replaces the procedural fallback geometry while preserving all physics colliders and terminal interactions.

If any `.glb` file is not present yet, the game automatically retains its detailed procedural 3D fallback model with zero errors.

## Expected Asset Paths & Authoring Conventions

- **Coordinate System**: Y-up (`+Y`), right-handed glTF standard
- **Pivot**: Bottom-center `(x = 0, y = 0, z = 0)` resting on the floor plane
- **Materials**: PBR metallic-roughness materials with embedded 1K/2K textures
- **Format**: Core glTF 2.0 binary `.glb`; avoid Draco compression because the default loader is not configured with a Draco decoder
- **Budget**: Aim for less than 5 MB per model and 25 MB total to keep loading and memory suitable for ordinary laptops
- **Gameplay props**: Do not include duplicate terminals, power cores, sockets, or collision geometry; these remain game-owned

| Asset Key | Expected Public Path | Forward Axis | Target Approximate Dimensions (W × H × D meters) |
| --- | --- | --- | --- |
| `robot` | `public/assets/models/robot.glb` | `+Z` | `~0.85 × 1.48 × 0.70` (rigged; supports locomotion and action clips) |
| `freight_train` | `public/assets/models/railway/freight_train.glb` | `+X` length | `~7.5 × 2.8 × 2.5` |
| `rail_tracks` | `public/assets/models/railway/rail_tracks.glb` | `+X` length | `~86.0 × 0.45 × 4.6` |
| `railway_station_intact` | `public/assets/models/railway/station_intact.glb` | `+X` length | `~13.2 × 4.4 × 4.4` |
| `railway_station_ruined` | `public/assets/models/railway/station_ruined.glb` | `+X` length | `~13.2 × 4.4 × 4.4` |
| `generator` | `public/assets/models/power_station/generator.glb` | `+X` | `~2.8 × 2.5 × 1.8` |
| `transformer` | `public/assets/models/power_station/transformer.glb` | `+Z` | `~2.35 × 3.2 × 2.4` |
| `industrial_building` | `public/assets/models/environment/industrial_building.glb` | `+Z` | `~11.0 × 7.5 × 8.5` |
| `industrial_crane` | `public/assets/models/environment/industrial_crane.glb` | `+Z` | `~10.4 × 6.0 × 2.2` |
| `origin_gate` | `public/assets/models/environment/origin_gate.glb` | `+Z` | `~17.8 × 13.1 × 4.2` |
| `origin_archive` | `public/assets/models/environment/origin_archive.glb` | `+Z` entry on the south side | `~50 × 97 × 50` |

The Origin Archive model replaces only the monumental chamber/spire shell. Keep its south entrance open; the archive terminal, central core, collision volumes, and ending interaction are supplied by gameplay code.

The robot loader blends available clips by name: `Idle`, `Walk`, `Run`, `Takeoff`, `Airborne`/`Jump`, `Fall`, `Landing`, `Interact`/`Activate`, `Pickup`/`Collect`, `Carry`/`Hold`, `Magnet`/`Grapple`, `Chrono`/`Time_Shift`, `Wake`/`Awakening`, and `Victory`/`Celebrate`. Missing clips use the procedural character animation; no robot model is currently included.
