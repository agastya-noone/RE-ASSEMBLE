# RE:ASSEMBLE External 3D Model Assets

Place professionally modelled `.glb` (or self-contained `.gltf`) PBR assets in the exact paths below.
When a file is present and valid, `AssetManager` automatically loads it, fits its scale/grounding to the landmark footprint, enables shadows, and replaces the procedural fallback geometry while preserving all physics colliders and terminal interactions.

If any `.glb` file is not present yet, the game automatically retains its detailed procedural 3D fallback model with zero errors.

## Expected Asset Paths & Authoring Conventions

- **Coordinate System**: Y-up (`+Y`), right-handed glTF standard
- **Pivot**: Bottom-center `(x = 0, y = 0, z = 0)` resting on the floor plane
- **Materials**: PBR `MeshStandardMaterial` / `MeshPhysicalMaterial` with embedded textures

| Asset Key | Expected Public Path | Forward Axis | Target Approximate Dimensions (W × H × D meters) |
| --- | --- | --- | --- |
| `robot` | `public/assets/models/robot.glb` | `+Z` | `~0.85 × 1.48 × 0.70` (supports `Idle`, `Walk`, `Jump` animation clips) |
| `freight_train` | `public/assets/models/railway/freight_train.glb` | `+X` length | `~7.5 × 2.8 × 2.5` |
| `rail_tracks` | `public/assets/models/railway/rail_tracks.glb` | `+X` length | `~86.0 × 0.45 × 4.6` |
| `generator` | `public/assets/models/power_station/generator.glb` | `+X` | `~2.8 × 2.5 × 1.8` |
| `transformer` | `public/assets/models/power_station/transformer.glb` | `+Z` | `~2.35 × 3.2 × 2.4` |
| `industrial_building` | `public/assets/models/environment/industrial_building.glb` | `+Z` | `~11.0 × 7.5 × 8.5` |
| `industrial_crane` | `public/assets/models/environment/industrial_crane.glb` | `+Z` | `~10.4 × 6.0 × 2.2` |
| `origin_gate` | `public/assets/models/environment/origin_gate.glb` | `+Z` | `~17.8 × 13.1 × 4.2` |
