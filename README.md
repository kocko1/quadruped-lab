# Quadruped Lab

Desktop robotics workbench for designing, wiring, programming, calibrating, and simulating a 12-DOF ESP32 quadruped robot.

## Features

- **Launcher**: the app opens on a robot chooser, the quadruped dog lab or the RC car simulator. "Skip this screen next time" remembers the choice, and the Robots button in either page brings the chooser back.
- **RC car simulator (MuJoCo)**: a sprung 1.2–1.3 kg car with its mass placed part by part (battery low in the tub, motor at the back, body shell on top), four tyres, a DS3218 steering servo, a 130, 370 or 3650 brushless motor through an open differential, a car ESC that brakes and only reverses after brake-neutral-reverse, and a 2S or 3S LiPo that sags under load. 4WD or rear-wheel drive. The control loop is the ESP32 firmware's (`car-autopilot.js`). Its eye is a VL53L5CX 8×8 depth sensor (64 distances, 4 m, tilted 5° down), with two VL53L0X on the bumper corners and an MPU6050: it sees how wide a gap is, things lower than the bumper, and a ramp from a wall by how the hits climb. The older setup, four VL53L0X lines, is still selectable for comparison. It estimates its own speed without wheel sensors, brakes for walls in time, meets ramps square and eases over crests, levels the car in the air, limits steering by speed, and stops wheelies and rollovers. In tight spaces it keeps its heading from the gyro and a 360° map of where there was room, and gets out of dead ends with planned K-turns. Driver assists (switchable) work in manual driving too, including emergency braking. Six courses: an obstacle arena, a slalom, a ramp jump, rough ground, a tight corridor with a dead end, a small room with the door behind the car, and a cluttered room with low boxes and chair legs. The 8×8 view, the 64 hits in 3D and the 4 m look-ahead are shown live.
- **RC car workspaces**: the car has the same shell as the dog lab: activity rail, context sidebar, Ctrl+K search, USB status and E-STOP, a serial console and a status bar.
  - **Learn**: seven lessons with knowledge checks (drivetrain, motors and ESCs, LiPo safety, steering, time-of-flight sensors, the autopilot, failsafes).
  - **Simulator**: the MuJoCo car above. **MCU Code** opens the firmware's C++ control loop in an editor, like the dog lab's: flash it to the simulated car, try it on the courses, and put it back into the Firmware sketch or export the .ino. The simulator runs that exact C++ (translated in the app), with errors shown by line; if it fails mid-run the built-in loop takes over.
  - **Hardware**: parts list with what you already own, wiring diagram and pin table, a 10-step assembly checklist, calculators (run time, C rating, battery divider, wire size) and troubleshooting.
  - **Setup**: steering trim and end points, ESC range, throttle limit, battery cut-off, Wi-Fi name and autopilot distances, with a steering preview. Trim, range and throttle limit can be tried live on a connected car.
  - **Firmware**: the ESP32 sketch built from the Setup values in a code editor, compile and USB upload through `arduino-cli`, keyboard driving and autopilot over USB, and live ToF, throttle, steering and battery plots. The sketch also serves a Wi-Fi drive page for a phone.
- **3D Studio (Three.js)**
  - **Frame & Leg Builder**: Adjust chassis dimensions, deck spacing, PLA+/PETG/Carbon Fiber mass, thigh/shin lengths (`L1`/`L2`), knee geometry (dog vs. insect), and servo class (`MG90S`, `MG996R`, `DS3218`), and export `robot_config.h`.
  - **Component Layout & CoG**: Place and swap all 8 onboard electronics modules across top, bottom, and under-belly slots with real-time Center of Gravity tracking, support polygon margin checks, preset layouts, and hover component descriptions.
  - **3D Pin-to-Pin Wiring**: Route deck-hugging wires across pins, toggle UBEC `5V`/`6V`/`7.4V` jumpers, filter rails by power or I2C/logic, and catch brownouts, over-voltage, missing ground, reversed capacitor, or swapped SDA/SCL before powering real hardware.
  - **Walk Test & Terrain Obstacles**: Test `Stand`, `Creep`, and `Trot` gaits across 7 terrain profiles (`Flat`, `Ramp`, `Step / Curb`, `Stairs`, `Bumpy`, `Side-Slope`, `Rocky Blocks`) with foot-lift clearance detection and IMU leveling, plus USB/Wi-Fi Digital Twin telemetry sync.
- **Hardware Bench**: Interactive Wokwi Wiring Bench (`@wokwi/elements` ESP32, MPU6050, servos & switch), SVG pinout schematic, tool visual guide, BOM tracker, battery runtime & AWG calculator, Three.js STL model inspector, and fault troubleshooting matrix.
- **Motion & Calibration**: Per-joint trim calibration (`calib.h` export), 12-servo self-test wizard, and multi-step pose sequencer (`poses.h` export).
- **Physics Bench**: MG90S/MG996R/DS3218 servo models (torque-speed curve, supply voltage, deadband, gear lash and gearbox inertia) driving real rigid bodies.
  - **Full robot (MuJoCo)**: a free-standing four-leg robot with 12 servo joints, held up only by its feet. Every electronics part sits at its chassis slot as its own mass, from the default layout or straight from the 3D Studio, so the centre of mass and inertia come from the real build. Trot and creep gaits with leg IK, gyro heading hold, IMU leveling from the MPU6050 position and centre-of-mass trim cross flat ground, a 20 mm step, a trench and a 10° ramp. Servo angles go out at the PCA9685's PWM rate (50 or 200 Hz), and all twelve servos share one UBEC (8, 10 or 20 A, set in the Studio or the bench) whose rail folds back when they ask for more than its rating. A side-shove test shows whether the servos can hold the stance, and the rear legs can take stronger servos than the front (they push the body forward and carry more load). Live speed and turn controls, plus tilt, speed, current and servo-load plots.
  - **Single leg (Rapier)**: one 3-DOF leg on a test stand with hold-weight, step-onto-block, push and battery-sag tests and live angle, torque and current plots.
- **MuJoCo test from the 3D Studio**: the Walk Test has a button that runs the robot you built, with its frame, servos, UBEC jumper and part layout, in the MuJoCo physics bench.
- **Firmware & Live Telemetry**: Built-in CodeMirror 6 C++ editor, ESP32 USB serial monitor, live telemetry plotter/CSV export, gamepad/keyboard Wi-Fi drive, and `arduino-cli` USB + Wi-Fi OTA flashing.
- **4-Stage Robotics Curriculum**: Interactive lessons, inline schematics, HTML5 canvas simulations, knowledge checks, lab notebook, and embedded video/doc viewer.

## Requirements

- **Node.js** 20+ and **npm**
- Optional: [`arduino-cli`](https://arduino.github.io/arduino-cli/) in `PATH` with the `esp32:esp32` core installed for direct USB or Wi-Fi OTA firmware uploads

## Getting Started

```bash
npm install
npm run dev
```

### Build Scripts

```bash
npm run build        # Build fonts, Three.js/CodeMirror bundles, Tailwind CSS, and app icons
npm run package:win  # Build Windows installer and portable executable in dist/
npm run package:mac  # Build macOS DMG in dist/
npm run package:linux # Build Linux AppImage in dist/
```

## Project Structure

```text
├── scripts/
│   ├── copy-fonts.js         # Copies local Inter & JetBrains Mono webfont files
│   ├── copy-mujoco-wasm.js   # Copies the MuJoCo WebAssembly binary next to the bench bundle
│   └── generate-icons.js     # Generates app SVG/PNG/ICO assets
├── src/
│   ├── main/
│   │   ├── main.js           # Electron main process, WebSerial, USB/OTA flashing, popouts
│   │   └── preload.js        # Context-isolated IPC bridge
│   └── renderer/
│       ├── launcher.html     # Start screen: choose the robot dog lab or the RC car simulator
│       ├── index.html        # Application UI and curriculum workspace
│       ├── car.html          # RC car app shell (same layout as the dog lab)
│       ├── car-app.js        # RC car workspaces: Learn, Simulator, Hardware, Setup, Firmware; USB serial
│       ├── car-sim-entry.js  # RC car simulator view: 3D, keyboard driving, autopilot & plots
│       ├── car-learn.js      # RC car content: parts, wiring, assembly, lessons, troubleshooting
│       ├── car-autopilot.js  # RC car control loop: speed estimate, assists, autopilot (the firmware mirrors it)
│       ├── car-firmware.js   # RC car ESP32 sketch generator (Wi-Fi + USB drive, ToF + IMU control loop, failsafes)
│       ├── car-sim-code.js   # RC car simulator's MCU Code drawer: edit the C++ control loop and run it on the car
│       ├── cpp-sim.js        # Runs Arduino-style C++ control loops in the simulators (shared by the car and the dog)
│       ├── sandbox3d-mujoco-car.js     # MuJoCo RC car: MJCF model, motor/ESC/LiPo, ToF sensors, autopilot & courses
│       ├── mujoco-loader.js            # Loads the MuJoCo WebAssembly module in the app pages
│       ├── studio-shell.js   # Multi-workspace desktop shell
│       ├── desktop-shell.js  # In-app link/video viewer & WebSerial bridge
│       ├── bench-upgrades.js # Calibration, self-test, OTA, plotter & pose UI
│       ├── learning-hub.js   # Learning Hub tracks, theory lessons & quizzes
│       ├── sandbox3d-entry.js# Three.js 3D quadruped builder, wiring & walk simulator
│       ├── sandbox3d-physics.js        # cannon-es rigid-body physics world for the 3D Studio
│       ├── sandbox3d-mcu-runtime.js    # ESP32/Arduino firmware presets & runtime for the 3D Studio
│       ├── sandbox3d-circuit-import.js # Imports Wokwi bench circuits as 3D hardware models
│       ├── servo-model.js              # Hobby-servo figures and leg IK shared by the physics benches
│       ├── sandbox3d-rapier-leg.js     # Rapier single-leg physics with hobby-servo models
│       ├── sandbox3d-mujoco-robot.js   # MuJoCo four-leg robot: MJCF model, part masses, gait controller, UBEC & test terrains
│       ├── leg-bench-entry.js          # Physics Bench: single-leg view and mode switch
│       ├── robot-bench-view.js         # Physics Bench full-robot view: 3D, tests & live plots
│       ├── bench-plot.js               # Shared canvas plots for the Physics Bench
│       ├── wokwi-bench-entry.js # Wokwi elements interactive wiring workbench
│       ├── wokwi-sim-engine.js  # Arduino/ESP32 C++ sketch transpiler & simulation runner
│       ├── wokwi-bench-tools.js # Code generator, power budget, BOM/SVG export, plotter & logic analyzer
│       ├── wokwi-erc-presets.js # Robotics presets, electrical rule check & part spec badges
│       ├── wokwi-learn-data.js  # Component guides, sketch explainer & fault coach data
│       ├── stl-viewer-entry.js
│       ├── code-editor-entry.js
│       └── input.css
├── package.json
├── start.bat                 # Windows shortcut for npm run dev
└── tailwind.config.js
```

## License

Copyright (c) 2026 kocko1. Licensed under [CC BY-NC-SA 4.0](LICENSE).

- **You may** change it and build your own projects on top of it.
- **Give credit**: link back to this repository and keep the copyright notice.
- **Non-commercial only**: you may not sell it or use it for commercial purposes.
- **Share alike**: if you share a modified version, it must use the same license.
