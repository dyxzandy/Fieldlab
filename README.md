<p align="center">
  <img src="docs/images/fieldlab.jpg" width="100%" alt="Fieldlab — Mechanics and DC circuits">
</p>

<p align="center">
  <strong><a href="https://github.com/dyxzandy/Fieldlab/archive/refs/tags/v1.0.0-preview.15.zip">Download&nbsp;ZIP</a></strong> &nbsp; · &nbsp;
  <a href="#run-your-first-experiment">Quick&nbsp;start</a> &nbsp; · &nbsp;
  <a href="Classroom-guide.md">Classroom&nbsp;guide</a> &nbsp; · &nbsp;
  <a href="docs/Manual.md">Manual</a>
</p>

**Fieldlab** is a virtual physics lab for the browser and Unity. Build an experiment on a 3D canvas, change one variable, and measure the result. Choose from **12 mechanics setups**, **10 circuits** and **4 magnetic field maps**, or start with a blank workspace. In the browser, place **71 individual 3D instruments** from **18 more experiments** alongside your mechanics equipment.

| [Mechanics](docs/Manual.md#make-a-mechanics-design) | [DC circuits](docs/Manual.md#build-a-circuit) |
| :--- | :--- |
| [![A cart at the top of an 18° ramp with a photogate at the bottom](docs/images/ramp.png)](docs/images/ramp.png) | [![A closed circuit with meters reading 6.00 V and 0.060 A](docs/images/circuit.png)](docs/images/circuit.png) |
| Does a higher starting point make the cart faster at the photogate? | At 6 V, what happens to the current when you double the resistance? |

*The screenshots show an earlier layout. In the current web app, use **Experiments** in the top bar to switch setups.*

## Run your first experiment

[Download the project ZIP](https://github.com/dyxzandy/Fieldlab/archive/refs/tags/v1.0.0-preview.15.zip), extract it and open **Fieldlab.html** in a modern browser. The lab works offline without a camera or an account. For an installable copy, see [Install the web app](docs/Manual.md#install-the-web-app).

1. Switch to **Circuits**, open **Ohm’s law** and select the **100 Ω** resistor. The ammeter reads **0.060 A**.
2. Set the resistance to **200 Ω**. Check that the current falls to **0.030 A**.
3. Select **Diagram** to trace the connections, or switch to **Mechanics** and choose an experiment by name.

**Unity** · In Unity Hub, add the extracted folder containing `Assets` and `ProjectSettings`. Use **Unity 2022.3.62f1** to open [Classroom.unity](Assets/Scenes/Classroom.unity) and press **Play**. The first import needs an internet connection. For tabletop placement on supported Android and iOS devices, follow the [mobile AR setup](docs/Manual.md#put-the-classroom-in-your-room).

**Camera AR** starts in a native mobile build. Allow camera access, scan a level surface and tap **Place lab**. From the virtual canvas, tap **AR** next to **View** while editing. The browser and installed web app use the virtual canvas only.

## Explore the labs

- **[Mechanics](docs/Manual.md#read-applied-forces)** · Open **Newton’s second law**. The amber arrows show equal pushes on two carts. Run the experiment and compare their accelerations under **Live data → Customize**.
- **[Circuits](docs/Manual.md#graph-a-circuit-over-time)** · Choose **RC charging**. In the right sidebar, drag across **Time graph** to read the capacitor voltage at one second, then choose **Discharge**. On a phone, tap **Data**. What happens to the curves if you double the capacitance?
- **[Magnetism](docs/Manual.md#map-magnetic-fields)** · Choose **Straight wire** and move the compass around it. Reverse the current and watch the needle. In the browser, **Use ammeter** copies a reading from your circuit.
- **[More labs](docs/Manual.md#more-labs-in-the-browser)** · Choose **Add tool** to bring one instrument into Mechanics or **Add setup** to bring the whole experiment with its current settings.

## Build on the main canvas

The web app opens **Energy on a ramp**. Choose **Experiments → Blank table** to start from scratch. Mix any of the **98 tools** on one canvas. You can press **Run** with a single instrument, even while it’s pinned. Guided experiments are available under **Setups**. On a phone, tap **Equipment**.

- **Ask Pip** with Ctrl+K or ⌘K. Try “pulley setup”, “how do I lift a piece?” or “why can’t I run?” The guide searches built-in help and the current design offline.
- **Explore** with the compass. Move with WASD, rise with E, descend with Q or use the on-screen controls.
- **Place repeatedly** to lay out a row of pieces. Save a selection in **Blueprints** to use it in another build.
- **Live data → Customize** shows measurements for the selected instrument. Try water depth, pan load or the angle of a light ray.
- **Properties → Instrument → Release** lets gravity and collisions move an instrument. Leave it pinned to record from a fixed position.

## Pour and weigh water

Place a **Hot beaker** and a **Cool beaker** on a blank table. Select the hot one and open **Instrument → Pour into…**. Pick the cool beaker and press **Run** at 0.25×. Compare **Received** and **Water temperature** in Live data. Reset, move the receiver aside and try again.

To weigh a beaker, set it on a **Balance** and choose **Release**. The pan supports the glass and its contents. Try the same experiment with less gravity.

## Bend light in water

1. Place a **Water beaker** on a blank table. Select it, then click **Ray box** in **Tools**. With auto-adjust on, Fieldlab tries to aim the new beam into the water.
2. Already have both pieces? Select either one and choose **Aim at water**. On the ray box, use **Aim from normal** to change the angle or **Point at…** to aim at another object.
3. Select the ray box and press **Run**. In **Live data → Customize**, compare **Angle of incidence** with **Angle of refraction**. Which angle is smaller as the ray enters the water?

For a quick start, ask Pip for “water refraction”. [Learn how the beam follows the equipment](docs/Manual.md#aim-a-ray-box).

## Try a water drop

Ask Pip for **splash**, choose **Prepare a water drop** and press **Run**. At 0.25× speed you can follow the splash, the rise in water level and the rebound of the ball. Reset and change the ball from 0.14 kg to 0.45 kg. Which one floats? Graph buoyancy and displaced water in **Live data → Customize**.

The same interactions work in your own builds. Drag an object over an open beaker or ripple tank. Lower a thermometer into the liquid, weigh a mass on a balance, shine a light through a lens or release one of two facing magnets. [See how the instruments interact](docs/Manual.md#physical-interactions-in-the-browser).

**Auto-adjust placement** lines up centers and edges and finds room for overlapping pieces. Hold **X** to bypass it or turn it off under **Grid and snapping**.

## Compare two lenses

1. In **Mechanics → Tools**, add a **Lens**, then an **Object arrow**. Drag the arrow toward the lens and watch the predicted image distance change.
2. Choose **Properties → Instrument → Model graph** to plot **Image distance** against **Object distance**.
3. Under **Related equipment**, choose **Select setup**, then **Copy**. Move the copy aside, change one lens’s optical power and compare the images. You can also [link readings between setups](docs/Manual.md#link-a-measurement-to-another-experiment).

## Resize equipment

Drag a blue corner to stretch length and width independently. Open **Properties → Size** to change height, enter exact measurements or enable **Keep proportions**. In the browser, press **S** to show individual axis handles. Circuit components keep their leads attached. [Read the sizing guide](docs/Manual.md#resize-equipment).

Try **Impulse and momentum**. Set the cart’s length to 27 cm and width to 15 cm. Its wheels stay round and the mass stays fixed. Run it through both photogates. Reset, reduce the first gate’s width to 13 cm and try again. The cart hits the frame. [See how the photogate measures a crossing](docs/Manual.md#measure-a-photogate-crossing).

On the browser’s Mechanics canvas, the 71 instruments from **More labs** also have solid parts. A rolling ball can strike a stand or pass between a platform’s legs if it fits.

## Measure and compare in the browser

| [Compare motion](docs/Manual.md#record-and-compare) | [Sweep a circuit setting](docs/Manual.md#sweep-a-circuit-setting-in-the-browser) |
| :--- | :--- |
| [![Speed against time for two carts driven by the same force](docs/images/comparison.png)](docs/images/comparison.png) | [![Current through a 100 Ω resistor as the supply varies from 1 to 12 V](docs/images/sweep.png)](docs/images/sweep.png) |
| Choose **Newton’s second law** and press **Run**, then open **Live data → Customize**. Select the second cart under **Compare with** and compare the slopes. Pin a trial to compare it with your next run. | Open **Ohm’s law → Sweep**. Select a point to inspect the current. **Apply** changes the circuit to that setting. **CSV** exports the whole series. |

Press **/** to search the equipment shelf or **M** to measure a distance. Click the question above the canvas for a short guide to the experiment. **Designs** stores named setups in this browser. Use **Export JSON** to move one to another device.

## Save a diagram, reopen the experiment

Each Fieldlab SVG contains an editable copy of the starting setup. In the browser, choose **Designs → Import JSON / SVG** and pick either file from the [examples](examples) folder. Move a component or change a value and run it again.

| [Forces on a ramp](examples/ramp.svg) | [Ohm’s law](examples/ohms-law.svg) |
| :--- | :--- |
| [![Weight, normal force, and friction on a 0.50 kg cart](examples/ramp.svg)](examples/ramp.svg) | [![Ohm’s law schematic showing current and voltage readings](examples/ohms-law.svg)](examples/ohms-law.svg) |

Use **JSON** to transfer mechanics and circuit designs between Unity and the browser. Unity skips the extra instruments and reading links on a Mechanics canvas. Keep a browser export to preserve those features. Magnetism and More labs also use browser-only JSON files. Export **CSV** for motion traces or meter readings. The [classroom guide](Classroom-guide.md) includes all 44 investigations and a table for recording trials.

## Explore the project

- [Equipment and controls](docs/Manual.md#select-and-arrange-equipment) · Search 27 mechanics pieces and 71 instruments in the browser. Shift-select groups, align pieces and wire terminals.
- [Simulation model](docs/Manual.md#model-and-verification) · Compare Unity PhysX and Cannon-es, including their contact approximations and the limits of the DC model.
- [Source map](docs/Manual.md#source-map) · Find the Unity scripts, circuit solver, browser renderer, and file format.
- [Contributing](CONTRIBUTING.md) · Run the browser tests, [report a problem](https://github.com/dyxzandy/Fieldlab/issues/new/choose), or propose an experiment.

**[Preview release](https://github.com/dyxzandy/Fieldlab/releases/tag/v1.0.0-preview.15)** · The browser build passed 462 tests. The Unity scripts passed compilation checks. Unity Editor import and on-device AR remain unverified.

[Unity](https://github.com/topics/unity) · [C#](https://github.com/topics/csharp) · [AR Foundation](https://github.com/topics/ar-foundation) · [Three.js](https://github.com/topics/threejs) · [WebGL](https://github.com/topics/webgl) · [Physics simulation](https://github.com/topics/physics-simulation) · [Circuit simulation](https://github.com/topics/circuit-simulator)
