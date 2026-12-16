# Physics investigations

Choose **Mechanics** (1–12), **Circuits** (13–22), **Magnetism** (23–26) or **More labs** (27 onward, browser only). Use **Experiments** to choose a setup, or tap its name on a small screen. In Unity, open **Magnetism** to see the field setups.

Work in pairs. One person makes a prediction and the other records a measurement. Swap roles after each trial. Use the same simulator for every run in a comparison.

For mechanics and circuits in the browser, click the question above the canvas or open **… → Experiment guide**. Follow **Set up** and **Measure**, then expand **Check your prediction** after recording your result. On a phone, use **Data** to find the graph or meter readings. The [manual](docs/Manual.md) explains the browser controls and Unity alternatives.

## 1 · Free fall

**Does mass affect fall time?**

The balls have masses of 0.10 kg and 0.50 kg. Both start 0.55 m above the platform. Predict the time to first contact with t = √(2h/g). Run at quarter speed, then use the first minimum in each ball’s Y position in the CSV to estimate its landing time. How close are the two times compared with the interval between samples?

In the browser, open **Live data → Customize**, choose **Position Y** and select the second ball under **Compare with**. Move the time slider to the first minimum. If the traces overlap, check both numerical readings.

## 2 · Projectile motion

**Does horizontal speed affect time in the air?**

One ball moves horizontally at 2.00 m/s while the other drops from rest. Both start at the same height. Use the front view and pause just before landing. Compare the heights. The 50 cm photogate stands 0.60 m along the path. Predict the crossing time by dividing this distance by the horizontal speed. A reading occurs when the ball’s center crosses the gate plane while the ball interrupts one or more of its five beams.

Reset and repeat at 3.00 m/s, keeping both release heights fixed. The faster ball reaches the gate higher in its flight. Check that both paths clear the crossbar, then compare the first landing times in the CSV.

## 3 · Newton’s second law

**How does mass affect acceleration at a fixed force?**

One cart carries a 0.50 kg mass. Each cart experiences 0.80 N on a frictionless table. Include the attached mass when calculating a = F/m. Run at quarter speed and pause near 0.50 s. Compare the two amber arrows. Open **Live data → Customize** in the browser and choose **Acceleration X** for the vertical axis. Select the other cart under **Compare with**. Check your predictions against 1.60 m/s² and 0.80 m/s². Then choose **Applied force X** as the comparison to see how the force changes over time. Move the weight to the other cart and repeat.

## 4 · Kinetic friction

**How far does each block travel before stopping?**

Both blocks start at 1.35 m/s. The mats have friction coefficients of 0.14 and 0.56. Use d = v₀²/(2μg) to predict the two stopping distances. Run until both blocks stop and read their distances. Repeat with twice the mass on one block. Check that each block stays on its mat throughout the trial.

## 5 · Energy on a ramp

**How does release height affect speed?**

Run the cart past the photogate. Record the release height above the table and crossing speed. Reset and move the cart to two lower starting points along the same ramp. Plot speed squared against height. Compare each gain in kinetic energy, ½mv², with the loss of gravitational potential energy, mgh. What could account for the difference?

## 6 · Impulse and momentum

**How much momentum does a constant force add between two gates?**

The 0.50 kg cart starts at rest under a 0.80 N force. Let it cross both gates. Select each gate and record the crossing time and speed. Compare F(t₂ − t₁) and m(v₂ − v₁). Move the second gate farther along the path and repeat. Keep friction at zero. In the browser, compare **Net impulse X** with **Momentum X**. Why do the traces overlap for this initial velocity?

**Check the clearance**

After your momentum trials, reset and select the cart. In **Properties → Size**, set its length to 27 cm and width to 15 cm. Run it through both gates. Reset and reduce the first gate’s width to 13 cm. Predict the crossing count, then observe at quarter speed. How does contact with the frame affect the forces on the cart? [Photogate instructions](docs/Manual.md#measure-a-photogate-crossing)

## 7 · 1D collisions

**How much momentum transfers between carts?**

Keep both carts at 0.50 kg. Run twice with restitution set to 0.20 and then 0.80 on both carts. Record each cart’s signed X velocity immediately before and after the collision. Compare total momentum, m₁v₁ + m₂v₂, and total kinetic energy across each collision. Which quantity changes more when you increase restitution?

## 8 · 2D collisions

**How is momentum shared along each axis?**

Choose the top view and watch the off-center collision. Export the trial and record each puck’s signed X and Z velocities just before and after impact. Add the two momenta separately for each axis. How can both pucks move sideways when the initial sideways momentum was zero? Reset, adjust the sideways offset slightly and repeat.

## 9 · Torque balance

**Where must each load sit to balance the beam?**

The left block has a mass of 0.20 kg and sits 0.18 m from the pivot. The right block has a mass of 0.40 kg and sits 0.09 m from it. Compare the opposing torques using τ = mgr. Run the setup, then reset and move the right block 0.03 m farther from the pivot. Predict which way the beam will turn. Find a new position for the left block that restores balance.

In the browser, press **M** and measure from the beam center to each block center. Use the magnitude of **ΔX** for the horizontal lever arm. The straight-line distance also includes the difference in height.

## 10 · Rolling motion

**Which reaches the bottom first, the wheel or the ball?**

Verify that the inclines and the gate positions match across the two lanes. Run and compare the first crossing times. Change both ramp friction settings by the same amount and repeat. Compare linear and angular speeds from the CSV. For rolling without slipping, the center speed is approximately the radius times the angular speed. Where do the data suggest sliding?

## 11 · Spring oscillations

**What happens to the period if you double the spring stiffness?**

Record the spring’s rest length, stiffness and damping. Run and export the trial. Find two consecutive maxima in the block’s X position. Their time difference is the period. Repeat with twice the stiffness and the same mass and damping. Compare the ratio of periods with the prediction from T ≈ 2π√(m/k) for weak damping.

To overlay both runs in the browser, track the block, select **Customize → Y axis → Position X** and choose **Pin trial** before resetting. Run the second trial for the same duration and compare the spacing between peaks.

## 12 · Simple pendulum

**Where is the ball fastest?**

Choose the front view. The rod connects the ball to a raised anchor. Run at quarter speed and record the ball’s speed at a turning point and at the bottom of the swing. Use Y positions in the CSV to estimate the vertical drop. Compare the lost gravitational potential energy with the kinetic energy gained.

## 13 · Ohm’s law

**How does voltage affect current at a fixed resistance?**

Use **Diagram** to identify the ammeter in series with the resistor and the voltmeter across it. Keep the resistor at 100 Ω. Predict the current at 3 V, 6 V and 9 V using I = V/R. Measure each current and voltage. Plot voltage against current. What does the slope represent?

In the browser, use **Meter readings → Sweep**. Vary the battery from 3 to 9 V with **3 points** and measure current on the resistor. The sweep plots current against voltage. How does its slope relate to the slope of your first plot?

## 14 · Electric power

**How does the rheostat change the lamp’s power?**

Keep the lamp at 60 Ω and the battery at 6 V. Try rheostat settings of 10 Ω, 50 Ω and 150 Ω. Record current, lamp voltage, lamp power and relative brightness. Compare the reported power with P = VI. How could the resistance of a real filament change as it heats up?

## 15 · Series circuits

**How is voltage shared by two resistors in series?**

The resistors are 100 Ω and 200 Ω. Work out the total resistance. At 6 V the supply current should be 0.020 A. Measure the voltage across each resistor in turn. Compare the sum of the drops with the source voltage. Predict the readings after interchanging the resistance values.

## 16 · Parallel circuits

**How do the branch currents compare with the total?**

Use **Diagram** to trace the two paths. Read the current in each resistor’s properties and the total on the ammeter. Check whether their sum equals the measured total. Disconnect one branch by tapping its wire. Predict and observe the voltage across the remaining branch. Undo the change.

## 17 · RC charging

**When does a capacitor reach 63% of the supply voltage?**

Keep the preset at 6 V, 1,000 Ω and 1,000 µF. Convert the capacitance to farads and predict the time constant τ = RC. Find **Time graph** in the right sidebar. On a phone, tap **Data**. Read capacitor voltage at 1 s. Compare with 3.79 V. Switch the graph to discharge and check the voltage after the same interval. Why do the two readings add to 6 V?

## 18 · RL circuit

**What slows the rise of current?**

Start with the 10 Ω resistor and 1,000 mH inductor. In the time graph, read the current at 0.10 s and compare with its final value of 0.60 A. Halve the inductance and repeat. Estimate the time to reach 63% of the final current in each run. How does the ratio compare with τ = L/R?

## 19 · LED circuit

**How does the series resistor affect the current?**

Keep the resistor at 330 Ω. Vary the supply from 1 V to 6 V and plot the LED current. Find where the current starts rising. Try a larger series resistance. In a separate copy, replace the LED with a diode and repeat. Keep the red post toward the positive side of the supply. Compare the two thresholds.

## 20 · Temperature sensor

**Can voltage indicate temperature?**

The 3 V source powers a divider with a fixed 1,000 Ω resistor and an NTC thermistor. Read the voltage across the thermistor at 25 °C. Increase the temperature by 10 °C twice. Are the two voltage changes equal? Use **Sweep** in the browser to plot voltage against temperature.

## 21 · Light sensor

**How does a photoresistor respond to light?**

Keep the supply at 6 V. Try 10, 100 and 1,000 lx on the LDR. Record resistance and voltage at each setting. At which setting do the two resistors each take half of the supply voltage? Explain your answer using the voltage divider rule.

## 22 · Fuse protection

**Where does the simulated fuse open?**

At 6 V with 50 Ω in series, calculate the current in mA. Compare a 200 mA fuse with a 100 mA fuse. Read the voltage across each fuse and check the ammeter. Predict the effect of doubling the resistance while keeping the lower rating.

In the browser, double the resistance after the 100 mA fuse opens. Read the current again. Then select the fuse and choose **Replace fuse**. What changed between those two readings?

## 23 · Bar magnet

**How quickly does the field weaken with distance?**

Leave the north pole pointing right. Place the probe on the horizontal axis beyond the pole. Measure field strength at 18 cm, 24 cm and 30 cm from the bar center. Flip the poles without moving the compass. Which changes, the strength or the direction?

## 24 · Opposite poles

**Do the fields reinforce in the gap?**

Record the horizontal and vertical components at the midpoint. Remove one magnet and repeat without moving the probe. Compare the original field with twice the single-magnet reading. Explain the direction using the pole labels.

## 25 · Like poles

**Where does the compass lose its preferred direction?**

Begin at the midpoint. Move the probe a little to the left and then the same distance to the right. Compare the signs of the horizontal field. Increase the strength of one bar and use a horizontal scan to find the new cancellation point.

## 26 · Straight wire

**How do current and distance affect the field?**

With 5 A flowing out of the page, place the probe 16 cm to the right of the wire. Predict the new field when you halve the distance. Reverse the current and check the signed Y component. In the browser, **Use ammeter** copies a reading from Circuits for another trial.

## More labs · Browser investigations

You can run each investigation below in **More labs** or [build it on the Mechanics canvas](docs/Manual.md#combine-equipment-on-the-mechanics-canvas). In **More labs**, choose **Add tool** for one instrument or **Add setup** for the guided experiment. In **Mechanics**, drag a tool from the shelf and press **Run**. A single pinned instrument can record data. Choose **Properties → Instrument → Release** if you want it to move during the trial.

To plot a trial, select a piece and open **Live data → Customize**. To vary one input in a guided calculation, choose **Graph** in **More labs** or **Model graph** in **Mechanics** when the model has the inputs it needs. Write down the units and describe the pattern before checking the model. Some animations run in slow motion. Use the measured values for calculations.

### Free builds in the browser

- **Weigh a falling object.** Drop a small mass onto a balance. Compare the peak pan force with the settled reading. Reset, reduce gravity and repeat. Predict how much the mass and the indicated load will each change.
- **Pour between beakers.** Add a hot and a cool beaker. On the hot one, choose **Instrument → Pour into…** and select the cool beaker. Record the receiver’s initial and final liquid mass and temperature. Use the mass actually transferred to predict the mixed temperature. Repeat with a plate over the opening.
- **Test the light path.** Shine a polarizer lamp onto the front of a light sensor. Insert a filter, turn it and add a second filter. Block the path with a wall. Which changes make the measured irradiance fall to zero?
- **Compare motion and spin.** Start a wheel and a hoop on the same incline. Graph **Translational energy** and **Rotational energy** for each. What fraction of the energy of each body is associated with rotation?

### Mechanics & fluids

| Investigation | Try this | Check |
| --- | --- | --- |
| 27 · Atwood machine | Put equal masses on both sides. Move 10 g from one side to the other. | How do acceleration and tension change at constant total mass? |
| 28 · Buoyancy | Start with the block out of the liquid. Submerge half its volume, then all of it. | Does the loss in spring balance reading equal the weight of displaced liquid? |
| 29 · Hydraulic lift | Increase the output piston area at fixed input force and travel. | Compare input and output work using force times distance. |

### Light & optics

| Investigation | Try this | Check |
| --- | --- | --- |
| 30 · Thin lenses | Use a +5 D lens. Move the object from 50 cm to 20 cm, then closer. | At what distance do the rays become parallel? Where does the image turn upright? |
| 31 · Curved mirrors | Keep the object fixed and vary curvature through zero. | Compare the signs of image distance and magnification. |
| 32 · Refraction | Set the upper index to 1.50 and the lower to 1.00. Increase the angle of incidence. | At what angle does the transmitted ray disappear? |
| 33 · Double slit | Keep wavelength and slit separation fixed. Double the screen distance. | Does the spacing between bright fringes double? |
| 34 · Diffraction grating | Increase the line density at fixed wavelength. | What happens to the highest observable order? |
| 35 · Polarizers | Set the first angle to 0° and the final angle to 90°. | Compare the final intensity at middle angles of 0°, 45° and 90°. |

### Waves & sound

| Investigation | Try this | Check |
| --- | --- | --- |
| 36 · Vibrating string | Fix the length, linear density and harmonic. Increase tension from 10 N to 40 N. | Does the frequency double or quadruple? |
| 37 · Resonance tube | Keep the air column at 50 cm. Choose the first three resonances. | Compare their frequencies with the ratio 1 ∶ 3 ∶ 5. |
| 38 · Ripple tank | Place the probe at X = 0. Change the phase offset from 0° to 180°. | How does the combined amplitude depend on the path difference and phase? |

### Heat & gases

| Investigation | Try this | Check |
| --- | --- | --- |
| 39 · Mixing water | Mix 200 g at 18 °C with 100 g at 78 °C. Increase the cup heat capacity. | Compare heat lost by the hot water with heat gained by the cool water and cup. |
| 40 · Ideal gas law | Compress 4 mmol of gas from 100 mL to 50 mL at 300 K. | Compare the two pressures and the two values of PV. |

### Fields & modern physics

| Investigation | Try this | Check |
| --- | --- | --- |
| 41 · Point charges | Use equal and opposite charges. Double their separation. | How does the force change? Can the midpoint have zero potential and a nonzero field? |
| 42 · Faraday induction | Vary the rotation rate of the coil at fixed field strength. | Compare peak induced voltage at two speeds. |
| 43 · AC transformer | Change the secondary turns while keeping the primary supply fixed. | Compare the voltage ratio with the turns ratio. |
| 44 · Photoelectric effect | Keep the work function fixed. Vary the light wavelength. | Where does emission stop? How does stopping potential change above threshold frequency? |

## How much does water bend light?

1. In **Mechanics**, place a **Water beaker** and click **Ray box** on the shelf. If you already have both, select either one and choose **Aim at water**. Leave both pieces pinned.
2. Predict which angle will be smaller as the ray enters the water. Select the ray box and read the angles of incidence and refraction. Both are measured from the normal, the line perpendicular to the water surface.
3. Press **Run** and choose **Record** in **Live data** to save both angles in the notebook. Open **Customize**, plot **Angle of incidence** and compare it with **Angle of refraction**. Why do you get two horizontal lines?
4. Reset and use **Instrument → Aim from normal** to repeat at 10°, 20° and 30°. Use degree mode to calculate sin(incidence) / sin(refraction) from each pair of readings. How close is each ratio to 1.333?

Try moving a block into the beam before it reaches the water. What happens to the two readings? See [Aim a ray box](docs/Manual.md#aim-a-ray-box) for the controls and optical assumptions.

## Will it float?

In the web app, ask Pip for **splash** and choose **Prepare a water drop**. This adds a water beaker and an editable 8 cm ball. Predict what happens at 0.14 kg and at 0.45 kg. Run each trial from the same height. In **Live data → Customize**, compare **Buoyant force** with **Weight**. Record the displaced volume once the ball settles. If it rests on the bottom, which additional force supports it?

## Build a buoyancy experiment piece by piece

1. In **Mechanics → Tools**, place a **Water beaker**. With the beaker selected, add a **Test block**. Open **Properties → Instrument → Related equipment** and add a **Spring balance** for the guided calculation.
2. Lift the test block clear of the water. On a computer, hold **Alt** and drag vertically. Use **Pose** for precise adjustments. Record **Spring reading** in newtons.
3. Lower the block in steps, keeping it over the beaker. Record the balance reading when half the block is submerged and again at full immersion. What happens to the water level?
4. Subtract each submerged reading from the reading in air. Compare the difference with the weight of the displaced water. Which variables did you hold fixed?

The guided calculation follows the calibrated **Test block**. To investigate a different shape, drop a free object into a beaker and use **Live data**. Select the object for **Buoyant force**, then select the beaker for **Displaced in vessel**.

## Compare two setups on one table

1. Open **More labs → Ideal gas law**. Start with 4 mmol of argon at 300 K and 100 mL. Choose **Add setup**.
2. Select the gas syringe. Open **Properties → Instrument → Related equipment**, choose **Select setup**, then **Copy**. Move the copy beside the original. Press **0** to frame both.
3. Select the original gas sensor and choose **Use a reading**. Link its **Temperature** to **Temperature** on the second setup. Keep the amount of gas fixed in both.
4. Drag one plunger to 50 mL while the other stays at 100 mL. Predict the pressure ratio, then compare the two **Absolute pressure** readings. Increase the first sensor’s temperature to 350 K. Which readings change, and which ratio stays the same?

## Design your own test

Choose **Blank table** or **Blank circuit**. Pan to an empty area and build one setup. Select it with Shift-click and use Ctrl/Cmd + D to make a second setup for comparison. Press 0 to frame both. Name the quantity you will change and the quantity you will measure. Pick at least two quantities to hold constant. Try three settings and repeat each trial. Save your design and export your data.

In the browser, press **/** to search for equipment. Choose **Grid and snapping → Snap distance** for repeatable spacing. Save each variation under a different name in **Designs**, then export a copy and the CSV readings for your partner.

| Trial | Setting and unit | Prediction | Measurement | What stayed fixed? |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |

Explain one pattern using your measurements. Identify a feature of the simulated apparatus that could differ from a real classroom experiment.
