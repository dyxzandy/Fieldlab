# Sixteen investigations

Choose **Mechanics** for the first twelve setups or **Circuits** for the last four. Select **Experiments** to choose a setup. On small screens or in Unity, select the experiment name. Work in pairs. One person makes a prediction and the other records a measurement. Swap roles after each trial. Use the same simulator for every run in a comparison.

In the browser, click the question above the canvas or open **… → Experiment guide**. Follow **Set up** and **Measure**, then expand **Check your prediction** after recording your result. On a phone, use **Data** to find the graph or meter readings. The [manual](docs/Manual.md) explains the browser controls and Unity alternatives.

## 1 · Free fall

**Does mass affect fall time?**

The balls have masses of 0.10 kg and 0.50 kg. Both start 0.55 m above the platform. Predict the time to first contact with t = √(2h/g). Run at quarter speed, then use the first minimum in each ball’s Y position in the CSV to estimate its landing time. How close are the two times compared with the interval between samples?

In the browser, open **Live data → Compare**, choose **Position Y** and select the second ball under **Compare with**. Move the time slider to the first minimum. If the traces overlap, check both numerical readings.

## 2 · Projectile motion

**Does horizontal speed affect time in the air?**

One ball moves horizontally at 2.00 m/s while the other drops from rest. Both start at the same height. Use the front view and pause just before landing. Compare the heights. Check the gate time against 0.60 m divided by the horizontal speed. Repeat at 3.00 m/s, keeping both release heights fixed. Compare the first landing times in the CSV.

## 3 · Newton’s second law

**How does mass affect acceleration at a fixed force?**

One cart carries a 0.50 kg mass. Each cart experiences 0.80 N on a frictionless table. Include the attached mass when calculating a = F/m. Run at quarter speed and pause near 0.50 s. Divide each speed by the elapsed time. Compare with the predicted accelerations of 1.60 m/s² and 0.80 m/s². Move the weight to the other cart and repeat.

## 4 · Kinetic friction

**How far does each block travel before stopping?**

Both blocks start at 1.35 m/s. The mats have friction coefficients of 0.14 and 0.56. Use d = v₀²/(2μg) to predict the two stopping distances. Run until both blocks stop and read their distances. Repeat with twice the mass on one block. Check that each block stays on its mat throughout the trial.

## 5 · Energy on a ramp

**How does release height affect speed?**

Run the cart past the photogate. Record the release height above the table and crossing speed. Reset and move the cart to two lower starting points along the same ramp. Plot speed squared against height. Compare each gain in kinetic energy, ½mv², with the loss of gravitational potential energy, mgh. What could account for the difference?

## 6 · Impulse and momentum

**How much momentum does a constant force add between two gates?**

The 0.50 kg cart starts at rest under a 0.80 N force. Let it cross both gates. Select each gate and record the crossing time and speed. Compare F(t₂ − t₁) and m(v₂ − v₁). Move the second gate farther along the path and repeat. Keep friction at zero.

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

To overlay both runs in the browser, track the block, select **Compare → Position X** and choose **Pin trial** before resetting. Run the second trial for the same duration and compare the spacing between peaks.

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

## Design your own test

Choose **Blank table** or **Blank circuit**. Pan to an empty area and build one setup. Select it with Shift-click and use Ctrl/Cmd + D to make a second setup for comparison. Press 0 to frame both. Name the quantity you will change and the quantity you will measure. Pick at least two quantities to hold constant. Try three settings and repeat each trial. Save your design and export your data.

In the browser, press **/** to search for equipment. Choose **Grid and snapping → Snap distance** for repeatable spacing. Save each variation under a different name in **Designs**, then export a copy and the CSV readings for your partner.

| Trial | Setting and unit | Prediction | Measurement | What stayed fixed? |
| --- | --- | --- | --- | --- |
| 1 | | | | |
| 2 | | | | |
| 3 | | | | |

Explain one pattern using your measurements. Identify a feature of the simulated apparatus that could differ from a real classroom experiment.
