using System;
using System.Globalization;
using System.Text;
using UnityEngine;

namespace Fieldlab
{
    // Both workspaces share one physical tabletop, AR anchor and camera.
    // Each keeps its own design, selection, undo history and saved setup.
    public sealed partial class Classroom
    {
        public const string CircuitSaveKey = "Fieldlab.circuit.1";
        [NonSerialized] public bool circuits, guides = true;
        [NonSerialized] public Circuit circuit;
        [NonSerialized] public Device device;
        [NonSerialized] public int terminal = -1;
        CircuitArt circuitArt;
        AlignGuides alignment;
        Device heldDevice;
        int touchedTerminal = -1, touchedWire = -1;

        public void SwapLab()
        {
            StopPointer();
            terminal = -1;
            messageEnd = 0;
            circuits = !circuits;
            if (circuits)
            {
                // Remove physics bodies and listeners before enabling the DC models.
                // experiment and selected still describe the editable mechanics setup.
                mode = Mode.Design;
                remainder = 0;
                bench.Build(new Experiment { rails = false }, null);
                if (circuitArt == null) circuitArt = new CircuitArt(bench.table);
                if (circuit == null) SetCircuit(Circuit.Preset(0));
                else RefreshCircuit();
            }
            else
            {
                circuitArt.Clear();
                ResetTrial();
            }
            Home();
            dirty = true;
        }

        void SetCircuit(Circuit design, int selectId = 0)
        {
            StopPointer();
            circuit = design;
            terminal = -1;
            extraDevices.Clear();
            device = circuit.Find(selectId) ?? (circuit.parts.Count > 0 ? circuit.parts[0] : null);
            RefreshCircuit();
            dirty = true;
        }

        public void LoadCircuit(int i)
        {
            if (!circuits || i < 0 || i >= Circuit.Names.Length) return;
            Checkpoint();
            SetCircuit(Circuit.Preset(i),i>=5 ? 6 : 0);
            Home();
        }

        public void AddDevice(DeviceKind kind)
        {
            if (!circuits) return;
            string before = Snapshot();
            var center = SpawnCenter;
            var added = circuit.Add(kind,center.x,center.z);
            if (added == null) { Notify("A circuit can hold up to 40 components."); return; }
            Remember(before);
            terminal = -1;
            SelectDevice(added,false);
            if (!ar.IsAR && (Mathf.Abs(added.x-pan.x)+Mathf.Abs(added.z-pan.z)>.42f*Span || Span<.32f)) Focus();
        }

        public void PickDevice(int id)
        {
            if (!circuits) return;
            SelectDevice(circuit.Find(id),Multi);
        }

        public void Wire(int key)
        {
            if (!circuits) return;
            if (key < 0 || key == terminal)
            {
                terminal = -1;
                DrawCircuit();
                return;
            }

            var endpoint = circuit.Find(key / 2);
            if (endpoint == null) return;
            extraDevices.Clear();
            device = endpoint;
            if (terminal < 0) terminal = key;
            else
            {
                string before = Snapshot();
                if (circuit.Connect(terminal,key)) Remember(before);
                else Notify("That connection is already in place or unavailable.");
                terminal = -1;
            }
            DrawCircuit();
        }

        public void CutWire(int index)
        {
            if (!circuits || index < 0 || index >= circuit.wires.Count) return;
            Checkpoint();
            circuit.Disconnect(index);
            Notify("Wire removed. Undo to reconnect it.");
            terminal = -1;
            DrawCircuit();
        }

        public void DeleteDevice()
        {
            if (!circuits || device == null) return;
            StopPointer();
            Checkpoint();
            circuit.wires.RemoveAll(w => IsGrouped(w.a / 2) || IsGrouped(w.b / 2));
            circuit.parts.RemoveAll(d => IsGrouped(d.id));
            circuit.Solve();
            extraDevices.Clear();
            terminal = -1;
            device = null;
            DrawCircuit();
        }

        // Value and switch edits change electrical behavior. Moving or turning
        // a part changes only its geometry, so those operations redraw the leads.
        public void RefreshCircuit()
        {
            if (!circuits) return;
            circuit.Solve();
            DrawCircuit(false);
        }

        public void ResizeDevice(Device d, float sx, float sy, float sz, float startX, float startZ)
        {
            if (!circuits || d != device) return;
            if (!circuit.Resize(d,sx,sy,sz,startX,startZ))
            {
                Notify("Move this component to make room for the new size.");
                return;
            }
            DrawCircuit(false);
        }

        void DrawCircuit(bool rebuildHud = true)
        {
            circuitArt.Sync(circuit, device?.id ?? 0, terminal);
            ShowGroup();
            if (rebuildHud) dirty = true;
        }

        void FlipSwitch()
        {
            if (device == null || device.kind != DeviceKind.Switch) return;
            Checkpoint();
            device.closed = !device.closed;
            RefreshCircuit();
            dirty = true;
        }

        void StartDeviceDrag(Ray ray, Vector2 pixel)
        {
            touchedTerminal = touchedWire = -1;
            heldDevice = null;
            if (!circuitArt.Hit(ray, out int id, out int socket))
            {
                touchedWire = circuitArt.HitWire(ray);
                return;
            }
            heldDevice = circuit.Find(id);
            if (heldDevice == null) return;
            touchedTerminal = additivePress ? -1 : socket;
            if (touchedTerminal >= 0) return;
            offset = new Vector3(heldDevice.x,0,heldDevice.z) - TablePoint(pixel);
        }

        void EndDeviceDrag(Vector2 pixel)
        {
            if (dragging)
            {
                if (touchedTerminal >= 0)
                {
                    var ray = ar.View.ScreenPointToRay(pixel);
                    if (circuitArt.Hit(ray,out _,out int socket) && socket >= 0 && socket != touchedTerminal)
                    {
                        terminal = touchedTerminal;
                        Wire(socket);
                    }
                    else Notify("Release on another terminal to connect a wire.");
                }
                if (heldDevice != null) dirty = true;
                return;
            }
            if (touchedWire >= 0) CutWire(touchedWire);
            else if (touchedTerminal >= 0) Wire(touchedTerminal);
            else
            {
                SelectDevice(heldDevice,additivePress);
                if (!additivePress && heldDevice?.kind == DeviceKind.Switch && terminal < 0) FlipSwitch();
            }
        }

        bool ClearSpot(Device item, int yaw, float goalX, float goalZ, out float x, out float z)
        {
            x = Mathf.Clamp(goalX,-Circuit.CanvasLimit,Circuit.CanvasLimit);
            z = Mathf.Clamp(goalZ,-Circuit.CanvasLimit,Circuit.CanvasLimit);
            foreach (var other in circuit.parts)
                if (item!=other && other.Overlaps(x,z,yaw,item)) return false;
            return true;
        }

        void MoveDevice(Vector3 goal)
        {
            var d = heldDevice;
            if (groupDrag != null)
            {
                groupDrag.Move(goal.x,goal.z,grid);
                DrawCircuit(false);
                ShowGuides(d.id,d.x,0,d.z);
                return;
            }
            if (grid) { goal.x = Mathf.Round(goal.x*100)*.01f; goal.z = Mathf.Round(goal.z*100)*.01f; }
            // Let a device slide along a neighbor's edge when the pointer
            // would otherwise drag one base through another.
            if (ClearSpot(d,d.yaw,goal.x,goal.z,out float x,out float z) ||
                ClearSpot(d,d.yaw,goal.x,d.z,out x,out z) ||
                ClearSpot(d,d.yaw,d.x,goal.z,out x,out z))
            {
                d.x = x; d.z = z;
                DrawCircuit(false);
            }
            ShowGuides(d.id,d.x,0,d.z);
        }

        public void ToggleGuides()
        {
            guides = !guides;
            if (!guides) alignment.Hide();
            dirty = true;
        }

        void ShowGuides(int id, float x, float y, float z)
        {
            if (!guides) return;
            const float tolerance = .01f;
            bool alignedX = Mathf.Abs(x) <= tolerance;
            bool alignedZ = Mathf.Abs(z) <= tolerance;
            if (circuits)
            {
                foreach (var other in circuit.parts)
                {
                    if (other.id == id || IsGrouped(other.id)) continue;
                    alignedX |= Mathf.Abs(other.x-x) <= tolerance;
                    alignedZ |= Mathf.Abs(other.z-z) <= tolerance;
                }
            }
            else
            {
                foreach (var part in experiment.parts)
                {
                    if (part.id == id || IsGrouped(part.id) || part.Link || part.mount == id || part.support == id) continue;
                    var center = part.Center;
                    alignedX |= Mathf.Abs(center.x-x) <= tolerance;
                    alignedZ |= Mathf.Abs(center.z-z) <= tolerance;
                }
            }
            alignment.Show(x,y,z,alignedX,alignedZ,FixedTable ? 0 : ar.IsAR ? 1 : Span);
        }

        public void SaveCircuit()
        {
            if (!circuits) return;
            PlayerPrefs.SetString(CircuitSaveKey,Snapshot());
            PlayerPrefs.Save();
            Notify("Circuit saved on this device.");
        }

        public void RestoreCircuit()
        {
            if (!circuits) return;
            if (!PlayerPrefs.HasKey(CircuitSaveKey)) { Notify("Save a circuit first."); return; }
            Circuit loaded;
            try { loaded = JsonUtility.FromJson<Circuit>(PlayerPrefs.GetString(CircuitSaveKey)); }
            catch (ArgumentException) { loaded = null; }
            if (loaded?.parts == null || loaded.parts.Exists(d=>d==null || !d.ValidateSize()) ||
                loaded.wires == null || loaded.lesson < 0 ||
                loaded.lesson >= Circuit.Names.Length)
            {
                Notify("The saved circuit could not be read.");
                return;
            }
            Checkpoint();
            SetCircuit(loaded);
            Home();
            Notify("Saved circuit restored.");
        }

        public void ExportCircuit()
        {
            if (!circuits) return;
            if (circuit.fault) { Notify("Resolve the circuit fault before exporting readings."); return; }
            if (circuit.parts.Count == 0) { Notify("Add a component to collect readings."); return; }
            var csv = new StringBuilder("id,kind,source_V,resistance_ohm,switch_closed,voltage_V,current_A,power_W,floating,red_terminal,black_terminal,capacitance_uF,inductance_mH,fuse_mA,tripped,temperature_C,illuminance_lx,charge_C,energy_J\n");
            foreach (var d in circuit.parts)
            {
                string Setting(DeviceKind k) => d.kind==k ? Reading(d.value) : "";
                csv.AppendFormat(CultureInfo.InvariantCulture,"{0},{1},{2},{3},{4},{5},{6},{7},{8},{9},{10},{11},{12},{13},{14},{15},{16},{17},{18}\n",
                    d.id,d.kind,d.kind==DeviceKind.Battery ? Reading(d.value) : "",
                    d.Load ? Reading(d.Resistance) : "",d.kind==DeviceKind.Switch ? d.closed.ToString() : "",
                    d.floating ? "" : Reading(d.voltage),Reading(d.current),d.floating ? "" : Reading(d.power),
                    d.floating,2*d.id,2*d.id+1,Setting(DeviceKind.Capacitor),Setting(DeviceKind.Inductor),
                    Setting(DeviceKind.Fuse),d.kind==DeviceKind.Fuse ? d.tripped.ToString() : "",
                    Setting(DeviceKind.Thermistor),Setting(DeviceKind.LDR),
                    !d.floating && d.kind==DeviceKind.Capacitor ? Reading(d.Charge) : "",
                    !d.floating && d.Storage ? Reading(d.Energy) : "");
            }
            SaveCsv("Fieldlab-DC",csv);
        }

        static string Reading(double value) => double.IsNaN(value) || double.IsInfinity(value)
            ? "" : value.ToString("G10",CultureInfo.InvariantCulture);
    }
}
