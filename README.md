<p align="center">
  <img src="docs/images/fieldlab.jpg" width="100%" alt="Fieldlab — Mechanics and DC circuits">
</p>

<p align="center">
  <strong><a href="https://fieldlab-physics.dyxzan.chatgpt.site/">Open&nbsp;Fieldlab</a></strong> &nbsp; · &nbsp;
  <a href="https://fieldlab-physics.dyxzan.chatgpt.site/?install=1">Install&nbsp;app</a> &nbsp; · &nbsp;
  <strong><a href="https://github.com/dyxzandy/Fieldlab/archive/refs/tags/v1.0.0-preview.5.zip">Download&nbsp;ZIP</a></strong> &nbsp; · &nbsp;
  <a href="#run-your-first-experiment">Quick&nbsp;start</a> &nbsp; · &nbsp;
  <a href="Classroom-guide.md">Classroom&nbsp;guide</a> &nbsp; · &nbsp;
  <a href="docs/Manual.md">Manual</a>
</p>

**Fieldlab** is a virtual physics lab for the browser and Unity. Build an experiment on a 3D canvas, change one variable, and measure the result. Start with **12 mechanics setups** and **4 DC circuits**, or build your own from a blank workspace.

| [Mechanics](docs/Manual.md#make-a-mechanics-design) | [DC circuits](docs/Manual.md#build-a-circuit) |
| :--- | :--- |
| [![A cart at the top of an 18° ramp with a photogate at the bottom](docs/images/ramp.png)](docs/images/ramp.png) | [![A closed circuit with meters reading 6.00 V and 0.060 A](docs/images/circuit.png)](docs/images/circuit.png) |
| Does a higher starting point make the cart faster at the photogate? | At 6 V, what happens to the current when you double the resistance? |

*The screenshots show an earlier layout. In the current web app, use **Experiments** in the top bar to switch setups.*

## Run your first experiment

[Open the virtual lab](https://fieldlab-physics.dyxzan.chatgpt.site/) in a modern browser. It’s free and requires no account or camera. [Install Fieldlab](https://fieldlab-physics.dyxzan.chatgpt.site/?install=1) to launch it from your home screen or desktop. Wait for **Ready offline** before disconnecting. See [installation and offline use](docs/Manual.md#install-the-web-app) for device instructions and a QR code.

1. In **Ohm’s law**, select the **100 Ω** resistor. The ammeter reads **0.060 A**.
2. Set the resistance to **200 Ω**. Check that the current falls to **0.030 A**.
3. Select **Diagram** to trace the connections, or switch to **Mechanics** and choose an experiment by name.

**Download** · [Get the ZIP](https://github.com/dyxzandy/Fieldlab/archive/refs/tags/v1.0.0-preview.5.zip) and extract it. Open `Fieldlab.html` for a single-file copy, or serve the contents of `PWA/` over HTTPS to host your own installable copy. The archive also includes the Unity project and two editable diagrams.

**Unity** · In Unity Hub, add the extracted folder containing `Assets` and `ProjectSettings`. Use **Unity 2022.3.62f1** to open [Classroom.unity](Assets/Scenes/Classroom.unity) and press **Play**. The first import needs an internet connection. For tabletop placement on supported Android and iOS devices, follow the [mobile AR setup](docs/Manual.md#put-the-classroom-in-your-room).

**Camera AR** starts in a native mobile build. Allow camera access, scan a level surface and tap **Place lab**. From the virtual canvas, tap **AR** next to **View** while editing. The browser and installed web app use the virtual canvas only.

## Resize equipment

Select one piece, then choose **Properties → Size**. In the browser, you can also press **S** and drag an axis handle. Try stretching a cart to 27 cm. Its wheels stay round and the mass stays fixed. Circuit components resize by percentage and keep their wires attached. **Reset size** restores the original dimensions. [Read the sizing guide](docs/Manual.md#resize-equipment).

## Measure and compare in the browser

| [Compare motion](docs/Manual.md#record-and-compare) | [Sweep a circuit setting](docs/Manual.md#sweep-a-circuit-setting-in-the-browser) |
| :--- | :--- |
| [![Speed against time for two carts driven by the same force](docs/images/comparison.png)](docs/images/comparison.png) | [![Current through a 100 Ω resistor as the supply varies from 1 to 12 V](docs/images/sweep.png)](docs/images/sweep.png) |
| Choose **Newton’s second law** and press **Run → Compare**. Select the second cart and compare the slopes. Pin a trial to compare it with your next run. | Open **Ohm’s law → Sweep**. Select a point to inspect the current. **Apply** changes the circuit to that setting. **CSV** exports the whole series. |

Press **/** to search the equipment shelf or **M** to measure a distance. Click the question above the canvas for a short guide to the experiment. **Designs** stores named setups in this browser. Use **Export JSON** to move one to another device.

## Save a diagram, reopen the experiment

Each Fieldlab SVG contains an editable copy of the starting setup. In the browser, choose **Designs → Import JSON / SVG** and pick either file from the [examples](examples) folder. Move a component or change a value and run it again.

| [Forces on a ramp](examples/ramp.svg) | [Ohm’s law](examples/ohms-law.svg) |
| :--- | :--- |
| [![Weight, normal force, and friction on a 0.50 kg cart](examples/ramp.svg)](examples/ramp.svg) | [![Ohm’s law schematic showing current and voltage readings](examples/ohms-law.svg)](examples/ohms-law.svg) |

Use **JSON** to transfer designs between Unity and the browser. Export **CSV** for motion traces or meter readings. The [classroom guide](Classroom-guide.md) includes all 16 investigations and a table for recording trials.

## Explore the project

- [Equipment and controls](docs/Manual.md#select-and-arrange-equipment) · Choose from 27 mechanics tools, Shift-select groups, align pieces, and wire terminals.
- [Simulation model](docs/Manual.md#model-and-verification) · Compare Unity PhysX and Cannon-es, including their contact approximations and the limits of the DC model.
- [Source map](docs/Manual.md#source-map) · Find the Unity scripts, circuit solver, browser renderer, and file format.
- [Contributing](CONTRIBUTING.md) · Run the browser tests, [report a problem](https://github.com/dyxzandy/Fieldlab/issues/new/choose), or propose an experiment.

**[Preview release](https://github.com/dyxzandy/Fieldlab/releases/tag/v1.0.0-preview.5)** · The browser build passed 114 tests. The Unity scripts passed compilation checks. Unity Editor import and on-device AR remain unverified.

[Unity](https://github.com/topics/unity) · [C#](https://github.com/topics/csharp) · [AR Foundation](https://github.com/topics/ar-foundation) · [Three.js](https://github.com/topics/threejs) · [WebGL](https://github.com/topics/webgl) · [Physics simulation](https://github.com/topics/physics-simulation) · [Circuit simulation](https://github.com/topics/circuit-simulator)
