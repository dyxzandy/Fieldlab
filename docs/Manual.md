# Fieldlab manual

[Project overview](../README.md) · [Classroom activities](../Classroom-guide.md) · [Mobile AR](#put-the-classroom-in-your-room) · [Model assumptions](#model-and-verification)

Build mechanical experiments and DC circuits on a continuous virtual canvas or a tracked AR surface. Map magnetic fields in two dimensions. In the browser, **More labs** adds 18 guided investigations. You can [place their 71 instruments on the Mechanics canvas](#combine-equipment-on-the-mechanics-canvas) individually or as complete setups. The Unity project targets **Unity 2022.3.62f1 LTS** with the built-in render pipeline. It has one entry scene, `Assets/Scenes/Classroom.unity`.

## First run

**Browser** · [Download the project ZIP](https://github.com/dyxzandy/Fieldlab/archive/refs/heads/main.zip), extract it and open `Fieldlab.html` in a modern browser. It opens **Energy on a ramp** in **Mechanics**. Select **Experiments** to change setups. On a small screen, tap the experiment name. Click the question above the canvas or choose **… → Experiment guide** for setup and measurement steps. Make a prediction before opening **Check your prediction**. For general controls, use **… → Lab guide**.

The browser draws the lab with WebGL 2 where available. It switches to Canvas 2D when WebGL 2 is unavailable. The simulation, camera controls and measurements are shared. Reflections, shadows and frame rates can differ. On wider screens the scale at the lower left shows horizontal distance at the camera focus. Use **Measure** for exact distances between points.

**Unity** · Use this version for camera tracking and placement on real surfaces.

1. Unzip the archive. In Unity Hub choose **Add project from disk** and select the **Fieldlab** folder containing Assets, Packages and ProjectSettings. The first import requires internet access to resolve Unity packages.
2. Open **Assets → Scenes → Classroom**. The scene contains a single controller. It creates the camera, lighting, apparatus and controls when you press **Play**. Use a landscape Game view.
3. Start **Free fall** at quarter speed. Press **Run** and compare the landing times of the two balls. Reset, change one mass and repeat. Open the experiment name to choose another setup.
4. Choose **Circuits** in the upper left. Select the 100 Ω resistor in **Ohm’s law**. Try 200 Ω and check the current. Use **Diagram** for the circuit schematic, or switch to **Mechanics** to inspect forces on a body.

## Install the web app

For a single-file copy, open `Fieldlab.html` from the extracted ZIP. To install Fieldlab on a home screen, serve the contents of the `PWA/` folder together on an HTTPS web server. Open the URL provided by that server. You can add `?install=1` to show the installation instructions.

<a href="https://github.com/dyxzandy/Fieldlab/blob/main/docs/Manual.md#install-the-web-app"><img src="images/install.png" width="172" alt="Fieldlab setup instructions on GitHub"></a>

*This QR code opens the setup instructions on GitHub.*

- **iPhone or iPad** · In Safari, tap **Share → Add to Home Screen**. Turn on **Open as Web App** if offered, then tap **Add**.
- **Android** · Open the link in Chrome. Tap **Install Fieldlab** if available, or use the browser menu and choose **Add to Home screen → Install**.
- **Computer** · In Chrome or Edge, use the install icon in the address bar or the browser's app installation menu. Safari on macOS Sonoma or later has **File → Add to Dock**.

Launch the new app once while online. Open **… → App & offline use** (or **Install Fieldlab** in a browser). Wait for **Ready offline** before disconnecting. The 44 investigations, equipment and analysis tools run locally. The Unity download requires internet access.

Saved designs stay in the current browser or app on this device. Existing files and hosted versions can have separate storage. To move a setup, choose **Designs → Export JSON** in the old copy, then **Designs → Import JSON / SVG** in the new app. Back up your designs before clearing site data. The browser checks for updates when you reopen the lab online. An update leaves open trials running.

## Explore and build in the browser

**Find something with Pip.** Tap the small robot or press Ctrl+K or ⌘K. Search for a tool like “lens”, a complete experiment like “lens setup”, a saved blueprint or a piece already on the canvas. Choose a result to add equipment or move the camera to an existing piece. Electrical components open in **Circuits**. For help, try “why can’t I run?” If pieces overlap, choose **Show me** to find them. Pip uses built-in search and checks the current design locally. It works offline and can miss questions outside its help topics.

**Explore.** In Mechanics, select the compass. Use WASD to travel, Q to descend and E to rise. Hold Shift to move four times faster. On touchscreens, hold the on-screen arrows, **Up** or **Down**. Choose **Done** or press Esc to leave. Use **Fit all** to return to your build.

**Build a row.** Choose **Experiments → Blank table**. Turn on **Place repeatedly** in Equipment and pick a cart. Click or tap each location. Press R to turn the next copy. Finish with **Done** or Esc. For a spring, rope, rod or hinge, choose the two endpoints on the canvas.

**Reuse a build.** Shift-click pieces or use **Select multiple**, then open **Blueprints**. Save your selection or the full build. Choose a saved build and tap where the copy should go. It keeps mounted masses and internal mechanical connections. Blueprints stay in this browser. Use **Designs** for a complete backup, including reading links and older diagram panels.

## Navigate the mechanics and circuits canvas

Drag an empty area to pan, right-drag to orbit and scroll or pinch to zoom. New equipment appears near the current view. In the browser the wheel zooms around the pointer, and holding a piece or the end of a wire at the canvas edge pans the view. Use **Fit all** if you lose your place. The camera menu also offers top, front and side views.

| Action in a virtual workspace | Desktop shortcut |
| --- | --- |
| Select, pan or orbit | V, H or O |
| Pan over a piece | Hold Space and drag |
| Resize with exact values | S in the browser |
| Frame the selection | F |
| Fit the whole experiment | 0 or Home |
| Hide or restore the panels | Z |
| Toggle alignment guides or grid snapping | G or B |
| Bypass automatic alignment and grid snapping during a drag in the browser | Hold X |
| Nudge in 1 cm or 10 cm increments | Arrows or Shift + arrows |
| Rotate in 15° or 1° steps | [ and ] or Shift with [ and ] |
| Rotate by a quarter turn in design mode | R |
| Duplicate the selection | Ctrl/Cmd + D |
| Search the browser shelf or open the equipment library | / or E |
| Measure distance in the browser or exit the ruler | M or Esc |
| Open browser Designs or Notebook | Ctrl/Cmd + S or N |
| Manage circuit wires in the browser | W |

Press **?** or open **… → Canvas shortcuts** in the browser for a reminder. The expand button hides panels. The cube button changes the camera. Unity places the camera controls at the bottom of the screen.

The grid and virtual floor continue as you pan. The former 1.60 m × 0.86 m bench is optional in **Mechanics → Environment**. Enabling rails restricts the trial to this bench. Select a clear area before adding equipment and switch off the rails for longer paths. Existing designs keep their saved rail setting. Design files accept X and Z positions up to 10,000 m either side of the origin, with reduced precision near the limit. Use 0–20 m for lift, 0.25×–3× for mechanical scale and whole degrees for circuit rotation. Each circuit allows up to 40 components and 240 leads.

### Grid and ruler in the browser

Open **Grid and snapping** beside the ruler. **Lines**, **Dots** and **Plain** change the background. **Snap to grid** rounds dragged positions independently of the background. Choosing a **Snap distance** of 1, 5 or 10 cm enables snapping. Grid spacing takes priority over alignment while dragging.

**Auto-adjust placement** is on by default for Mechanics and Circuits. Drag an object close to another centerline or edge. A green guide shows the match. When you let go, Fieldlab looks for nearby space to clear an overlap. A selected group moves together. If a group overlaps itself or the area is too crowded, separate the pieces individually. In Mechanics, select a piece with a red overlap warning and use **Clear overlap** to try again.

For precise placement, hold **X** during the drag or turn off **Auto-adjust placement** and **Snap to grid**. You can also enter exact coordinates in **Pose**. Circuits still requires clearance between components. Turning off **Alignment guides** hides the lines independently of snapping.

Select the ruler or press **M**. Tap two points or drag from A to B. Drag either endpoint to adjust it. Read the straight-line distance and signed changes in X, Y and Z in meters. The teal dots follow equipment centers, even during a trial. Turn off **Snap to centers** with the magnet to place free endpoints. Use **Top** for the horizontal plane or **Front** and **Side** to measure vertically. Grid snapping also applies to free endpoints. Use **Clear measurement** to start over or **Esc** to return to selection.

## Select and arrange equipment

- In the browser, press **/** to search the left shelf. Try “slope” for a ramp, “timer” for a photogate or “voltage” for electrical equipment. Press **Enter** to choose the first match or **Esc** to clear the search. During a mechanics trial the shelf searches tracked bodies instead.
- **Shift-click** any piece to add it to the selection. Shift-click again to remove it. In the browser, Shift-drag from empty space to draw a selection rectangle. On touchscreens turn on **Multi-select** in Unity or the dotted selection icon in the browser camera controls. Turn it off again to wire circuits.
- Drag any selected solid to move the group. Delete removes the selection and any attached links or wires. Undo restores the edit. Rotate or copy a group to keep its arrangement. A duplicate includes the wires or mechanical links between selected endpoints and attached loads. The inspector controls the primary item. Tap an empty area to clear the selection.
- **Guides** appear while moving pieces. Blue lines follow the piece and turn green near an aligned center or table axis. The vertical line shows lift. Toggle them with **View → Guides** on the Unity virtual canvas or **Grid and snapping → Alignment guides** in the browser.
- Mechanics and Circuits keep separate active designs and undo histories. Export motion samples before switching labs. Unity resets the trial on switching. The browser pauses it.

## Build a circuit

![The Ohm’s law circuit with a 6 V source and a 100 Ω resistor](images/circuit.png)

Open **Experiments** or select the experiment name. The ten setups cover Ohm’s law, electric power, series and parallel circuits, RC and RL transients, LEDs, temperature and light sensors, and fuses. Use **Blank circuit** to wire your own design. Select a battery, switch, resistor, rheostat, lamp, ammeter or voltmeter from the equipment shelf. Select a placed component to set its value. The supply ranges from 1 to 12 V. Resistors and lamps range from 1 to 1,000 Ω, and rheostats from 1 to 500 Ω.

| Additional component | Setting and behavior |
| --- | --- |
| Capacitor | 1–10,000 µF. At steady DC it acts as an open circuit. Charge is CV and stored energy is ½CV². In the browser, disconnected plates retain charge until a discharge path is available or you choose **Reset charge**. |
| Inductor | 1–10,000 mH. At steady DC it acts as an ideal wire. Stored energy is ½LI². |
| Diode | Conducts forward from the red terminal above 0.7 V with a 1 Ω slope resistance. |
| LED | Forward threshold of 2 V with a 10 Ω slope resistance. Add a series resistor to control current. |
| Fuse | 10–2,000 mA. Opens immediately above its rating. In the browser, reduce the current and choose **Replace fuse**. Changing its rating also installs a fresh fuse. |
| Thermistor | Set 0–100 °C. Resistance falls as temperature rises, with 1 kΩ at 25 °C and a beta value of 3,950 K. |
| Photoresistor (LDR) | Set 1–10,000 lx. Resistance falls as illumination rises, with 1 kΩ at 100 lx. |

**Drag from one terminal to another** to add a wire. Alternatively, tap the terminals in sequence. Several leads may share a terminal. To remove a wire, tap the middle of it. Undo restores it. Where wires cross or are hard to reach, choose **Wires** and pick the named endpoints or remove the desired connection from the list.

For a new loop, connect the battery's red terminal to the switch. Connect the other side of the switch to the resistor, the resistor to the ammeter's red terminal and the ammeter's black terminal back to the battery's black terminal. Connect the voltmeter across the resistor. Close the switch to see the current. The model updates immediately.

- An ideal ammeter measures current **in series**. Positive current enters its red terminal. A voltmeter measures red potential minus black potential across two points. Reversing a meter reverses the sign. A dash indicates that a reading is undefined.
- The switch changes the conducting path. The rheostat adjusts resistance, and the lamp's glow responds to power. The model assumes ideal DC sources, wires and meters, and a constant lamp resistance. The main meters and sweep show the DC steady state. The model ignores self-heating. Current and power for a battery are positive when it supplies the circuit.
- A direct short, bypassed ammeter or redundant ideal source loop can leave no unique solution. Remove a lead or undo the last change. Use **Readings** and **Export** in Unity. In the browser use **Meter readings → Record** for successive snapshots or **CSV** for the current solution.

### Graph a circuit over time

Try **RC charging**. The time constant τ is RC for a series RC circuit or L/R for a series RL circuit. Use ohms, farads and henries to obtain seconds. After one time constant the charging capacitor voltage or rising inductor current reaches about 63% of its final value. During discharge about 37% of its starting value remains.

1. In the browser, **Time graph** appears in the right sidebar under Properties for any nonempty circuit. Tap **Data** on a phone. An ordinary DC circuit produces a flat trace. Add a capacitor or inductor to investigate a transient. Set **Start** to **Energize from zero** for zero initial capacitor voltage and inductor current in the circuit as drawn.
2. To study switching, choose a switch to change state at time zero after the original circuit reaches steady DC. In the RC and RL setups, **Discharge** (labeled **Discharge through resistor** in the expanded view) disconnects the supply and completes the return path together. Keep the two switches from closing simultaneously.
3. Choose a component, reading and duration in seconds. Drag across the graph or focus it and use the arrow keys to inspect samples. The expand button opens a larger graph at the same time and keeps the sidebar in sync. Compare voltage, current or power. A capacitor also has charge in coulombs, and both storage devices have energy in joules. Export the trace as CSV.

The graph uses a copy of the circuit and numerical integration. It shows 501 samples including time zero. Shorten the duration to resolve rapid changes. If the circuit cannot be solved, check for a series resistance and a path for inductor current after switching.

In the browser, open the supply switch in **RC charging** while the second switch stays open. The capacitor holds 6 V. The graph’s **Hold charge** option shows the steady voltage. Choose **Close Switch 07** to see it decay through the resistor. **Energize from zero** runs a separate trial with empty capacitors. Browser designs save stored charge and tripped fuses. The model assumes ideal insulation and instantaneous fuse operation.

In Unity, select a connected component and use **Time graph** in the right panel. Cycle the measurement with the button above the plot. Expand it for a larger view and CSV export. The analytical response covers a linear circuit with a single capacitor or inductor and a resistive return path. Other configurations show steady DC. The original RC and RL layouts also support **Discharge** over five time constants.

### Sweep a circuit setting in the browser

![Current through a 100 Ω resistor plotted from 1 to 12 V](images/sweep.png)

Open **Meter readings → Sweep**. On a phone, open **Data** first. Under **Vary**, pick an adjustable component, such as a battery or light sensor. Under **Measure on**, choose the component to observe, then select current, voltage or power under **Reading**. Set **Start**, **End** and **Points**. A sweep includes both endpoints and accepts up to 41 distinct settings within the component’s range.

Select a point on the graph or a table row to read a value. Use **CSV** to export all points. Previewing and exporting leave the live circuit unchanged. To try a setting in the lab, choose the button showing its value, such as **Apply 9 V**. Undo restores the previous setting.

## Map magnetic fields

Open **Magnetism** and choose **Bar magnet**, **Opposite poles**, **Like poles** or **Straight wire**. Move the compass probe to read the field strength and signed X and Y components in microteslas (µT). At a point where the fields cancel, the compass has no preferred direction.

- Drag a source to move it. The bar angle gives the north pole direction, measured counterclockwise from positive X. Reverse the poles to test your prediction. In the browser, drag a blue corner to change the bar length.
- A dot marks wire current toward you and a cross marks current away. In the browser, **Use ammeter** copies the circuit reading once. Repeat after changing the circuit.
- In the browser, arrange up to ten sources. Choose **Graph** to vary probe X or Y, bar strength or wire current. Read field strength or either signed component. **Record** keeps individual readings and **Export CSV** saves a scan.
- Unity provides a separate 2D map with up to four sources. Scan X or Y and choose **Export scan CSV** to save 241 samples. Close the map to return to the previous lab. The map is kept for the current session only.

The model adds the static fields of all sources in air. A bar uses two poles with a smoothed field near the ends. Each wire is straight and effectively infinite, with uniform current over a radius of 1.2 cm. The model omits Earth’s field and motion of the sources under magnetic forces.

## More labs in the browser

Search for a tool or question, then select a setup from **Mechanics & fluids**, **Light & optics**, **Waves & sound**, **Heat & gases** or **Fields & modern physics**. Open the title above the apparatus for a guide to the model. Some animations use slow motion. Use the displayed measurements and units for calculations.

1. Drag the blue points on the apparatus or change a slider in **Settings**. Watch **Measurements** update. On a phone, tap **Data** for the readings.
2. Choose **Graph**. Set any adjustable input on the **X axis** and any measured output on the **Y axis**. The graph varies one setting while holding the others fixed. Select a point to inspect it or export the scan as CSV.
3. For a table of your own trials, press **Record** after each change. **Export readings** saves the recorded settings and measurements for that experiment. Download them before closing the session.

The browser can save named setups and exchange JSON for Magnetism and More labs. Export data separately. The editable diagram and Unity transfer instructions below apply to Mechanics and Circuits.

### Combine equipment on the Mechanics canvas

In **Mechanics**, open the equipment shelf. On a phone, tap **Equipment**. Choose **Tools** for individual pieces or **Setups** for a complete experiment. Browse all **98 tools** and **18 setups** by topic, or press **/** and search by name. Click a result to add it near the current view, or drag it onto the canvas where you want it.

**Press Run with the pieces you have.** A single instrument can record data while pinned. For example, add a **Water beaker**, press **Run** and select **Water depth** in **Live data**. Reset, choose **Add ball above water**, then select the beaker again and repeat. How does the trace change when the ball hits?

Use **Properties → Instrument** to change an instrument’s settings. All 71 instruments start pinned. Other objects can still hit them. Choose **Release** to let an instrument fall, rotate or swing on a connector. Its initial **Body mass** of 0.25 kg is an editable estimate for motion and collisions. Choose **Pin** to fix it in place again.

If you already have an experiment open in **More labs**, use **Add tool** to choose one instrument or **Add setup** to place the whole experiment with its current settings. Each piece is a separate 3D object on the Mechanics canvas.

| Guided experiment | Start with | Other tools in the example |
| --- | --- | --- |
| Thin lenses | Lens | Object arrow, Optical ruler |
| Atwood machine | Pulley | Mass A, Mass B, Travel ruler |
| Buoyancy | Water beaker | Test block, Spring balance, Retort stand |
| Ripple tank | Ripple tank | Dipper A, Dipper B, Wave probe |
| Ideal gas law | Gas syringe | Gas plunger, Pressure gauge, Gas sensor |
| AC transformer | Iron core | Primary coil, Secondary coil, AC source, AC voltmeter, Load resistor |

**Combine instruments and compare readings**

1. Add a **Lens**. Its **Live data** includes **Focal length** and **Ray detected**. Aim a ray box through it, press **Run** and check whether the beam reaches it.
2. Reset and select the lens. Add **Object arrow** from the shelf. Fieldlab groups compatible pieces when possible. If you have several benches, select a piece of the intended bench first.
3. Drag the arrow along the optical axis. The lens and arrow together give a prediction for image distance. Change **Optical power** on the lens or **Object height** on the arrow. Use **Pose** and **Size** to arrange each piece.
4. With just the lens and arrow, choose **Properties → Instrument → Model graph** to plot **Image distance** against **Object distance**. The model varies one input while holding the others fixed. [Live data](#record-and-compare) records what happens during a trial.

Under **Related equipment**, select another piece by name, add a single accessory or choose **Add remaining tools**. To compare two benches, choose **Select setup**, then **Copy**. Drag the copy aside and press **0** to frame both. Open the setup number to separate a piece or join a compatible group. **Align setup** restores the guided arrangement using the current settings. To edit a diagram saved in preview 8, select it and choose **Separate into tools**. Undo restores the diagram.

The browser canvas holds **256 pieces** in total, including instruments, mechanical bodies, connectors and sensors. Beakers and tubes have hollow interiors, so an object small enough to clear the rim can enter. A platform has a deck, four legs and feet, leaving space beneath the deck.

### Aim a ray box

1. Place a **Water beaker** on a clear part of the canvas and select it. Click **Ray box** on the shelf. With **Auto-adjust placement** on, Fieldlab tries to aim the new box at the selected or nearby water. Dragging a box onto the canvas lets you choose its location yourself.
2. If the pieces are already on the table, select either one and choose **Aim at water**. Fieldlab moves and turns the box above the water. Leave room over the opening and keep the vessel level. With several possible targets, select the vessel you want to use.
3. Select the box. When light enters the top of the water from the air, **Instrument → Aim from normal** moves the box to change the angle. Try 10°, then 30°. The rim can limit the angle on a partly filled vessel. Raise **Water fill** to try a larger angle.
4. Read the angles in Properties. Press **Run**, then open **Live data → Customize**. Set **Y axis** to **Angle of refraction** and **Compare with** to **Angle of incidence**. Try **Reflected power** to see the percentage reflected at the first boundary. With both pieces fixed, the measurements stay constant.

For a different target, select the ray box and choose **Point at…**. This turns the box and can raise it for clearance. Use **Pose** to aim the red aperture by hand. Aiming sets the pose once. Moving the target later changes where the light hits.

Ask Pip for “water refraction” to try this quickly. **Try water refraction** reuses available equipment and adds a ray box or water beaker if needed. When a box and filled vessel are already available, **Aim at water** uses the existing pair.

The angles are measured from the surface normal. The model uses Snell’s law with refractive indices of 1 for air and 1.333 for water. It treats the surface as smooth and ignores the thin clear walls of a beaker. A beam can reflect internally, pass through the liquid or hit another object. If there is no transmitted ray, there is no angle of refraction to plot.

For two adjustable materials, choose **Setups → Refraction**. The aligned ray box uses its side port and the **Incidence** control. Lifting or turning the box away from the bench returns control to its red aperture. Under **Related equipment**, open the setup number and choose **Align setup** to restore the guided arrangement.

### Physical interactions in the browser

**Water.** Open **Experiments → Blank table**. Add a **Water beaker**, **Hot beaker**, **Cool beaker** or **Ripple tank**. Set **Water fill** in Properties. Choose **Add ball above water** or drag a suitable object over the opening. Hold Alt and drag up to change release height. Run at 0.25× to see the splash.

- Select an object during a trial to read its immersed fraction and buoyant force. The free-body diagram includes the combined water force. **Live data → Customize → Water and fields** offers displacement and force components.
- To pour between vessels, select the pinned source and choose **Instrument → Pour into…**. Choose a level receiver. This sets an editable position and tilt above the opening. Press **Run**. Try moving the receiver, covering the opening or changing the tilt. For custom gravity use **Pose** to aim by hand.
- Select the receiver to check **Received**, **Liquid mass** and **Water temperature**. A hot and a cool stream mix by mass assuming equal specific heat. Water from an ordinary beaker or tank starts at 20 °C. Overflow can fall into another vessel. Liquid that lands on the floor or a solid leaves the simulation. Reset restores the design.
- The canvas uses the 3D vessel dimensions, fill level and density. **Empty mass** refers to the shell. The guided calorimetry and buoyancy calculations have their own calibrated inputs. The model masses describe the guided example. For a physical pour use measured liquid mass in each vessel.
- The solver uses a gravity-level surface, displaced volume, and parcels in free flight. Spray is visual. During motion the retained liquid travels with the vessel. Its rotational inertia uses the average depth about a fixed shell reference point. The model omits detailed sloshing, evaporation and heat transfer to the room.

**Thermometers and balances.** Lower a thermometer or gas sensor tip into the liquid to follow its temperature. The gas sensor reads in kelvin. Set a movable object on the **Balance**. During a trial, **Pan force** measures the force pressing on the pan. **Pan load** converts it to grams using a calibration of 9.81 m/s². It changes with local gravity, impacts and extra forces. A pin can carry a load. Choose **Release** to let it rest fully on the pan.

**Springs.** Place a **Spring balance** above a movable mass. Join them with a **Spring** and select the balance. Press **Run** and plot **Spring force**. With several springs attached, the balance reports the magnitude of their combined force.

**Ripples.** Immerse one **Dipper A** and a **Wave probe** in the same tank. Add **Dipper B** at equal distance and try phase offsets of 0° and 180°. Lift one dipper out and compare **Relative amplitude**. The free canvas uses an ideal periodic wave with a 7 cm wavelength in beakers. The ripple tank has an adjustable wavelength.

**Induction.** Put the rotor, load and galvanometer together. Move a magnet near the coil or rotate its poles. Compare **Transverse field**, **Induced EMF** and **Induced current**. Reversing the field reverses the needle. A magnetic field that stays constant through a stationary coil produces no current. The trial estimates flux using the field at the center of a small loop and an ideal resistive circuit. It omits magnetic braking and self-inductance. The guided graph assumes a uniform field.

**Magnets and charges.** Put a **Left magnet** and **Right magnet** about 20 cm apart along X. Choose **Release** on one magnet, run, reset and turn the other through 180°. Compare attraction and repulsion. The simulation approximates each magnet with two poles and limits very large forces at close range. Charges from separate experiments also interact. Their forces can be tiny compared with friction. An electric probe samples the total field and potential at its tip. The force gauge reads the nearest pair of charges in µN, with negative values for attraction. For a pair in different dielectric settings, the calculation uses the geometric mean of their relative permittivities.

**Light.** Place a **Slit light**, **Grating light** or **Polarizer lamp** on its own. Position a lens or mirror in the beam. Lift a block into its path and watch it intercept the rays. Free rays use simple thin-lens and curved-mirror approximations, up to 3 m of travel and eight changes of direction. Light passes through a slit, grating or polarizer only if the beam reaches it. A covered screen goes dark. Turn the front face of a **Light sensor** toward a polarizer lamp to measure irradiance. Screen patterns use representative diffraction orders with geometric rays. The model omits a full diffraction envelope. A separate [ray box](#aim-a-ray-box) continues to shine across the canvas.

Light, field arrows and diagram leads have no rigid mass. Circuit wiring and the magnetic field map use their respective workspaces. Use a reading to pass a compatible value between experiments.

### Link a measurement to another experiment

1. Add an **Atwood machine** setup and a cart. Select a piece of the complete Atwood setup and choose **Use a reading**.
2. Choose **String tension** as the source and the cart’s **Force X** as the destination. **Copy once** sets the force for this trial. **Link** keeps it up to date as you change a hanging mass. This transfers a number in newtons. The cart and pulley have no mechanical connection.
3. Change a mass and check the cart’s force before pressing **Run**. Fieldlab converts units and rounds to the receiving control’s step. An out-of-range or unavailable reading breaks the link and leaves the last accepted value. To disconnect a link, edit the receiving setting or press the link’s ×. Undo restores the previous state.

**Save and reopen** the table in **Designs**. Browser JSON preserves complete and partial setups, positions, sizes, settings and reading links. Earlier files with grouped diagrams still open as diagrams. Unity supports up to 80 mechanics pieces and skips browser instruments, their connections, diagrams and reading links. Keep the original browser export for further editing.

## Diagrams and files

In the browser, open **Designs** (the folder icon), name your setup and select **Save**. Select a saved name to reopen it in its own workspace. Use **Update** to replace a design in the current workspace or save a new name for a separate trial. Both updates and deletions require confirmation. With five or more designs, search by name or workspace. Older saves appear as **Previous setup** or **Previous circuit**.

Designs stay in the current browser. If storage is unavailable or full, new saves last only in the current tab. Export JSON to keep a portable copy. Saving during a run keeps the starting setup. Export measurements separately.

![Fieldlab showing the forces on a cart on an inclined plane](images/forces.png)

[Downloadable examples](../examples) include the experimental design inside each diagram. To try one, select the SVG on GitHub, choose **Download raw file**, then import the downloaded file in Fieldlab.

**Circuit diagram** draws electrical symbols, connections and readings. A crossing without a junction does not join the wires. Use the switch control to compare open and closed circuits. In Unity, tap the switch symbol to select it first. In a crowded browser diagram, matching numbered node labels also represent a connection.

**Free-body diagram** shows projected forces on a selected body. Switch between XY, ZY and XZ to inspect a different plane. Unity shows the starting forces. The browser shows the design state or a paused snapshot. Small arrows are enlarged to keep them visible. Read numerical values for magnitudes. Support and friction are estimates from a single contact plane. Impacts, multiple contacts and many constraint reactions are excluded. Unity also omits air drag from this diagram.

| Task | Unity | Browser |
| --- | --- | --- |
| Keep an editable experiment | Save icon → Export design | Designs → Export JSON |
| Export a diagram with its editable setup | Diagram → Export SVG | Diagram or Free-body → Export SVG |
| Reopen a JSON or Fieldlab SVG | Save icon → Import design | Designs → Import JSON / SVG |
| Transfer by clipboard | Import or export design → Paste or copy JSON | Designs → Copy or paste design |

Unity Editor opens a file picker. Built players write files under `Application.persistentDataPath`. Each workspace uses `Fieldlab-mechanics.json` or `Fieldlab-circuits.json` and `Fieldlab-free-body.svg` or `Fieldlab-circuit.svg`. Export replaces the corresponding player file. A built player's import button reads its workspace JSON file. Use the clipboard option to transfer text directly. Browser exports download to the usual downloads folder.

An imported file opens its workspace. Undo recovers the previous setup. Import accepts Fieldlab designs up to 1 MB. An exported SVG contains the initial design in its metadata. External editors may remove that metadata. The image preserves the current diagram, and reopening it restores the initial experiment, including components and wiring. Measurements are separate CSV files. The shared format uses Unity table coordinates and integer component IDs. The browser converts the mechanical Z axis and related angles on transfer.

## Make a mechanics design

![The cart, ramp, and photogate in the energy experiment](images/ramp.png)

Open **Experiments** or select the experiment name for 12 setups from **Free fall** through **Simple pendulum**. Choose **Blank table** in the picker to start your own design. The browser holds up to **256 pieces** and Unity holds up to **80**, including connectors and sensors. Unity stores one design per workspace on the device. Undo and redo work while editing.

Scroll inside the left equipment shelf to move from bodies to structures, surfaces, connections and sensors. Scrolling there leaves your camera in place. On a phone in the browser, tap **Equipment**. The browser shelf includes the 27 mechanics pieces below and [71 instruments from More labs](#combine-equipment-on-the-mechanics-canvas). Use **Tools** to add one item or **Setups** for a complete experiment. Use the layers button to select a hidden object or connector by name.

| Category | Equipment |
| --- | --- |
| Moving bodies | Cart, block, mass, ball, puck, cylinder, domino, plank, wheel, hoop, cone, beam |
| Structures | Ramp, platform, wall, bumper, post, steps, anchor |
| Surfaces | Friction mat, trampoline, conveyor |
| Connections | Spring, rope, rod, hinge |
| Measurement | Photogate |

Select a friction mat and open **Surface** for ice, mat and sand presets. The compact shelf uses the ball, block and ramp in place of the separate marble, crate and wedge entries. Older designs and starter layouts retain their original pieces.

### Resize equipment

Select one piece in edit mode. Drag its body to move it or a blue corner to resize it. In Mechanics and Circuits, length and width change independently by default.

| Goal | Control |
| --- | --- |
| Stretch the footprint freely | Drag a blue corner along an edge to change one dimension, or diagonally to change both. You can make a cart longer and narrower in a single drag. |
| Scale all dimensions together | In **Properties → Size**, enable **Keep proportions on corner drag** (**Keep proportions** in Unity). Drag a blue corner. Turn the option off to resume free stretching. |
| Set one dimension precisely | Edit that field in **Size**. In the browser you can also press **S** and drag an axis handle. These controls work independently of the corner setting. |

On a phone, tap **Properties** at the bottom of the web app. The axis handles follow the orientation of the piece. If an axis points toward the camera, rotate the view or use the slider.

- Mechanics dimensions are in centimetres and include any uniform scale. Length runs along local X, width along Z and height along Y. A diameter controls linked axes on round equipment. The mass of the solid stays fixed when dimensions change. Changing the size of a filled vessel changes its liquid volume.
- A ramp keeps its angle as you change length. Set **Rise Y** to adjust the angle for a given horizontal run. Set width to change the lane. A cart resting on the incline follows the deck as it changes.
- Circuit components resize independently from 50% to 250% per axis. Connected leads follow the terminals. The component may shift to make room. Voltage and resistance settings stay fixed.
- **Reset size** restores the equipment dimensions and uniform scale. A ramp retains its angle. With multiple pieces selected, Size edits the active piece. Select just one for canvas handles. Springs, ropes and rods have separate length settings. A hinge connects two points.

Saved designs and editable SVG diagrams retain these measurements. Older designs use the original dimensions for any missing fields.

### Control motion in three dimensions

- **Setup** changes frequently used values such as mass, initial speed and applied force. Select a ramp to change length and incline, or a conveyor to set belt speed and direction. Scale changes dimensions and leaves mass unchanged.
- **Pose → Move** sets X, Y and Z. X runs across the table and Y points up. Z runs along its depth. Drag a piece horizontally or use Alt and drag to lift it on desktop. **Pose → Rotate** sets roll about X, yaw about Y and tilt about Z.
- In Unity, **Pose → Options** has controls for scale, a 1 cm grid and switching **Snap** to **Free**. In the browser, **Pose** switches between **Snap to supports** and **Free placement**. Snap seats objects on supports and uses Y as extra lift. Free uses the object's base position directly. Use it for stacks, hanging pieces and unsupported starts. Check that rotated pieces clear the table.
- **Motion** sets the initial velocity, sustained force and initial spin. X and Z components of velocity and force follow the piece's orientation. Y is vertical relative to the table. Spin starts in the piece's local axes in degrees per second. The blue arrow shows the initial direction of travel.
- **Body → Material** controls restitution, gravity scale and air resistance. **Body → Locks** can pin a whole piece or lock any combination of the three translations and three rotations. For a slider, lock movement in Y and Z and all rotations. Leave X free.
- **Surface** changes friction and bounce on supports. The environment settings control the gravity vector, default restitution, table friction and edge rails. Choose the infinite floor for a trial without edge stops.
- Place a silver mass on a cart or block in snap mode to attach it. One load fits each host. Drag it away to unload. The combined body has the total mass and shares a motion record.

### Read applied forces

Set a nonzero force on an unpinned body. The amber arrow shows the applied force in newtons. When the arrow points toward you it appears as a dot, and when it points away it appears as a cross. Read the number for magnitude because the display scales the arrow for visibility. Toggle **Grid and snapping → Forces and fields** in the browser or **Forces** in Unity. Use the free-body diagram to inspect other forces.

### Connect two pieces

Place both pieces first. Choose a connector, then select two different endpoints. At least one must be an unpinned moving body. A mounted mass, photogate or connector cannot be an endpoint. In the browser you can connect instruments from **More labs**. Release one first if both ends are pinned. Use an anchor for a fixed end. In the browser, moving bodies can hit the span of a spring, rod or rope and the solid parts of a hinge. The contact impulse acts on the connected pieces. A spring uses the outer width of the coil and a slack rope follows its visible curve. These simplified connectors have no independent mass, do not wrap around obstacles and do not collide with each other. In Unity, connectors act through their endpoint constraints.

| Tool | How it works |
| --- | --- |
| Spring | Pulls or pushes toward its rest length. Adjust length, stiffness and damping. |
| Rope | Allows slack up to its maximum length. |
| Rod | Keeps the two centers a fixed distance apart while allowing a swing. |
| Hinge | Pivots the first body about its local Z axis through its center relative to the second piece. Choose the rotating piece first. |

For a spring, rope or rod, **Match distance** sets the length to the current center separation. Start with a matched rod or rope to avoid an abrupt correction. To stretch a spring, shorten the rest length after connecting it. Removing an endpoint also removes its connectors.

### Inspect a trial

Drag empty space to pan, right-drag to orbit and pinch or scroll to zoom. Switch among orbit, front, side and top views to line up pieces. In AR, move your device. Separate overlapping solids before starting. In the browser, a red selection marks a blocked starting position. Move or resize the piece until it clears the obstacle. In the browser, you can run a trial with a movable body, a photogate or any instrument, including one that stays pinned.

Use the rate button to cycle through normal, half and quarter speed. Pause before impact and step forward 1/60 s at a time. A trial lasts up to 30 simulated seconds. Reset restores the starting design. On desktop, Space runs or pauses, R resets an active trial, Delete removes a selected piece and Ctrl/Cmd + Z undoes an edit.

### Rolling and sliding

Launch a cart along its wheelbase, then sideways on the same surface. Lateral grip opposes skidding. An upside-down cart slides on its deck. The cart wheels animate relative to the supporting surface, including a moving conveyor. The cart model neglects separate axle inertia.

On a ramp, compare a wheel with a hoop. Smooth circular contact models the rolling surface while edges and side impacts use the solid geometry. With air resistance set to zero a freely spinning wheel has no imposed angular decay.

### Measure a photogate crossing

1. Place the **Photogate** across the track. Align its opening with the path of the body. The feet, uprights and crossbar are solid. Leave room for the wheels, any attached mass and the full height of a bouncing or airborne body.
2. Select the gate and use **Size → Width Z** for side clearance or **Height Y** for overhead clearance. These measurements include the frame. In the browser, **Clear opening** gives the usable width between the feet and the height below the bar. Use the top and side views to check alignment. Choose **Surface** to adjust friction and restitution on the solid frame or an instrument.
3. Run the trial and select the gate to read the crossing count, latest time and speed. A crossing counts once when the body’s center crosses the sensing plane while the body interrupts at least one of five horizontal beams. Blocking several beams at once still gives a single reading. The object must clear the beams before it can count again.

If no crossing appears, watch the motion at quarter speed. The body may have struck the frame, passed outside the opening or slipped between beams. A tighter opening can change the motion you intend to measure.

## Record and compare

![Speed graphs for two carts with different masses under the same driving force](images/comparison.png)

Select a body, instrument or photogate on the browser canvas. Press **Run** and open **Live data → Customize**. On a phone, tap **Data** first. Opening the graph pauses the run. You can also choose your axes before the trial and press **Run** from the graph.

1. Choose a **Y axis**. Look under **Instrument** for readings specific to the selected tool, such as **Water depth** on a beaker or **Gate speed** on a photogate. For motion, try net force X during a collision or acceleration Y during a fall. Keep **Time** on the **X axis** or choose another measurement.
2. Use **Compare with** to overlay another quantity for the same body or the same quantity for a second body. Check both scales when the units differ. Try **Include zero** and **Points**. Move the time slider to inspect both readings at the same instant.
3. For two runs, choose **Pin trial** before resetting. Change one setting and run again. A dash marks a missing sample. **Replace pin** stores a new reference for this tab.
4. **Export CSV** in the graph saves the displayed traces. **CSV** in **Live data** saves the full current trial. Save a copy before closing the tab.

In Unity, use the **Vertical axis** and **Horizontal axis** selectors in **Live data**. Choose **Export trial CSV** to keep measurements.

The graph uses the loaded mass for momentum and force. Acceleration is the change in velocity over the preceding 1/60 s. Net force is mass times this acceleration, so impact readings are averages over a sample interval. Both are undefined at the initial sample. Applied force is the sustained force set in **Motion**. Compare it with net force to detect effects such as friction. Net impulse is the change in momentum since the start. Applied power is the dot product of applied force and velocity. Gravitational potential energy uses the world origin as its reference.

In the browser, a zero is a measured value. A dash or a gap means the chosen reading was unavailable. For example, a thermometer needs its tip in water and a photogate reports speed after a crossing. A fixed instrument can give a horizontal trace. Select a connector during a trial to check the separation of the endpoints.

**Record** adds the tracked object, total mass, elapsed time, path length and peak speed to the session notebook. The browser also saves available instrument readings with their units. Pause to record several objects at the same instant. Unity keeps up to 30 readings. Use **Notebook → Export current trial CSV** in Unity or the **CSV** button in the browser before resetting. In the browser, **Notebook → Download readings** exports the recorded summaries for the active workspace.

At 60 samples per simulated second, the CSV records each independent body's time in seconds and measurements including mass in kg, position in m, velocity in m/s, acceleration in m/s², force in N and angular velocity in rad/s. The browser’s full trial CSV also includes instruments and photogates. Filter by object ID and use the unit in each column heading. Unavailable readings have empty cells. Use the signed components for momentum. In the browser, **Kinetic energy** includes translation (½mv²) and rotation (½ω·Iω). Graph both separately or choose **Kinetic + gravitational**. The sum excludes springs, other bodies and fields. **Total mass** includes loads and changes as a vessel fills or drains. The CSV uses the mass at each sample. Speed is the magnitude of the velocity.

Unity writes CSV files to `Application.persistentDataPath` and logs the exact path.

| Platform | Location |
| --- | --- |
| Unity Editor | The Console prints the full file path |
| Android | App-specific storage under Android/data/org.fieldlab.classroom/files |
| iOS | Documents inside the app container, accessible through Xcode Devices and Simulators |

See [44 investigations](../Classroom-guide.md) for activities and prediction prompts.

## Put the classroom in your room

The Unity Editor and desktop builds use the virtual canvas. Camera AR needs an ARCore-compatible Android device or an ARKit-compatible iPhone or iPad. The app uses Unity's built-in render pipeline with AR Foundation 5.1.6. Keep the built-in pipeline selected for the camera background.

### Build a mobile player

1. In Unity Hub, install Unity 2022.3.62f1 with Android Build Support including the SDK, NDK and OpenJDK, or iOS Build Support for an Xcode export. Add and open the folder containing `Assets`, `Packages` and `ProjectSettings`. Allow the package download and compilation to finish.
2. Open `Assets/Scenes/Classroom.unity`. In **Edit > Project Settings > Player > Other Settings** keep **Active Input Handling** on **Both** or **Input Manager (Old)**. The classroom controls use the legacy input API. The AR camera supports either pose driver. If Unity offers to enable the new input backend alone, decline or change this setting back and restart Unity.
3. In **File > Build Settings**, select **Android** or **iOS** and click **Switch Platform**. Wait for the platform switch to finish. Choose **Fieldlab > Configure mobile AR** once for each target. This creates provider settings under `Assets/XR`, enables the target's loader, sets landscape orientation and lists Classroom first. Allow the editor to finish recompiling. Under **Project Settings > XR Plug-in Management** check that the active mobile tab shows the matching provider with **Initialize XR on Startup** checked.
4. On Android, choose **Build And Run** with an authorized device connected. Configuration uses Google ARCore, OpenGL ES 3, IL2CPP, ARM64 and API 24 or higher. If prompted, install or update Google Play Services for AR.
5. On iOS, choose **Build**, open the exported Xcode project on a Mac, select a signing team and unique bundle identifier, then run on the device. Configuration uses Apple ARKit, Metal, an iOS 13 minimum and a camera usage description. Use a higher deployment target if required by your Xcode release.

### Place and check the lab

The native Android and iOS builds open in placement mode automatically. The browser and installed PWA have a virtual canvas only. If you chose **Virtual table** or **Virtual canvas** in the mobile build, return to edit mode and tap **AR** beside **View** on the bottom toolbar. Older mobile builds show a scan-frame icon at this location. During a mechanics trial, reset to edit before opening AR.

Allow camera access and move the device slowly across a well-lit, textured table or floor. Point the center of the screen at the intended center of the lab. The outline shows a 1.60 m × 0.86 m reference area around the chosen view center. In AR the grid is replaced by a local tabletop. With rails off, the simulation floor extends beyond it. The app does not detect real obstacles or the edges of your furniture. Keep experiments in reach and use the virtual view for large layouts. Check that the outline fits the real surface, then tap **Place lab** when the button becomes active. The scanner tests only the center point against a detected upward-facing plane. A single AR anchor keeps the lab registered as you move around it. Tracking corrections move the camera coordinate system so they do not disturb the experiment.

Try walking a short distance sideways while keeping the lab in view. Check that its feet stay on the selected surface, drag a block to the ramp, then run and reset a trial. If tracking is lost, point back toward the same area or place the table again. AR placement lasts for the current session. The virtual view remains available if AR services or camera access are unavailable.

## Model and verification

- Unity advances PhysX at 180 Hz. Carts use four low-resistance tyre colliders and animated wheels. Wheel rotation follows distance travelled. Their friction multiplier is 0.12, compared with 0.25 for pucks and 1 for other moving bodies. This approximates rolling resistance. Static and dynamic friction share a setting. Surface and body bounce combine using the larger value. Objects such as wheels, cones and hoops use simplified collision shapes.
- The browser companion uses Three.js and the Cannon-es 3D rigid-body solver at 240 Hz with extra substeps for demanding motion. Contact and constraint approximations differ between engines. At the starting camera orientation, positive Z is away from the viewer in Unity and toward the viewer in the browser. Use one engine for a comparison, especially when studying rolling, collisions or stiff springs. Both models use finite simulation steps. Small, fast bodies or heavily constrained designs can produce larger errors.
- **Fieldlab → Test DC circuits** checks current, voltage, power balance, reversed probes and fault recovery. **Fieldlab → Test magnetism** checks magnetic field calculations. **Fieldlab → Test experiment layouts** runs editor checks on the catalog, supports, links, rotations, overlaps and presets. With Classroom in Play mode and the lab in design mode, **Fieldlab → Test motion in Play mode** runs the native motion checks, then restores the design. The separate browser tests are in `Browser/`.
- The C# source was compiler-checked against Unity 2022.3 runtime and AR package references. The editor check used a 2021.1 UnityEditor API reference alongside the XR editor packages. Layout and motion formula tests ran outside Unity with equivalent vector math. The DC solver ran independently. File transfer was tested against C# field models using .NET serialization outside Unity. Unity import, native PhysX tests, shader compilation, mobile builds and device tracking still require verification in Unity and on hardware.

## Source map

| File | Purpose |
| --- | --- |
| Assets/Scripts/Classroom.cs | Scene, input, trial states, undo, CSV and local saves |
| Assets/Scripts/Experiment.cs | Equipment, layout rules, presets and validation |
| Assets/Scripts/Bench.cs and MotionLaws.cs | PhysX, contacts, constraints, sensors and telemetry |
| Assets/Scripts/LabArt*.cs, LabObjects.cs, LabFixtures.cs, LabShapes.cs and LabLinks.cs | Procedural models and animations |
| Assets/Resources/FieldlabSurface.shader and FieldlabCanvas.shader | Surface rendering and continuous grid |
| Assets/Scripts/LabHud.cs, EquipmentHud.cs and SpeedPlot.cs | Touch controls, equipment, inspector, readings and graph |
| Assets/Scripts/Circuit.cs, CircuitController.cs, CircuitHud.cs and CircuitArt.cs | DC model, interaction, controls and 3D equipment |
| Assets/Scripts/GraphHud.cs, TrialMetrics.cs and AppliedForceGraphic.cs | Mechanics plots, sample calculations and force arrows |
| Assets/Scripts/CircuitTraceHud.cs | RC and RL graphs |
| Assets/Scripts/MagneticField.cs, MagneticMap.cs and MagnetismHud.cs | Magnetic field model, map and probe controls |
| Assets/Scripts/AlignGuides.cs, GroupSelection.cs, GroupDrag.cs and GroupMarkers.cs | Alignment and multi-selection |
| Assets/Scripts/DesignFiles.cs and DiagramsHud.cs | Editable files, schematics and force diagrams |
| Assets/Scripts/TabletopAR.cs | AR session, surface detection and anchoring |
| Assets/Editor | Platform setup and verification menus |
| Browser/colliders.js, gate.js, fixtures.js and fixture-parts.js | Photogate optics, frame dimensions and instrument collision shapes |
| Browser/link-contact.js | Contacts between mechanical connectors and third-party solids |
| Browser/tools.js and tools-{optics,waves,matter,induction}.js | Individual instruments, setup assembly, 3D placement and measurements |
| Browser/ray-aim.js, beam-placement.js, spatial-optics.js and refractive-volume.js | Ray direction, aiming, intersections, reflection and refraction |
| Browser/instrument-data.js and plots.js | Instrument readings, live graphs and CSV columns |
| Browser/lab-canvas.js, lab-pins.js, lab-objects.js and lab-transfer.js | Earlier grouped diagrams, projected geometry, drag controls and reading links |
| Browser/time-graph.js | Shared sidebar and expanded circuit traces |
| Browser | Browser source, PWA manifest, offline worker, tests and build instructions |
| PWA | Generated files for HTTPS hosting, including the install icons and versioned service worker |

Inter, Lucide, Cannon-es and Three.js notices are in [Notices](../Notices). The browser file includes its dependency notices.
