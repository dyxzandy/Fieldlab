using System;
using System.Collections.Generic;
using UnityEngine;

namespace Fieldlab
{
    public sealed partial class Classroom
    {
        [NonSerialized] public bool Additive;
        readonly List<Part> extraParts = new List<Part>();
        readonly List<Device> extraDevices = new List<Device>();
        GroupMarkers markers;
        GroupDrag groupDrag;
        bool additivePress;
        bool Multi => Editing && (Additive || Input.GetKey(KeyCode.LeftShift) || Input.GetKey(KeyCode.RightShift));
        public int GroupCount => circuits ? (device == null ? 0 : 1 + extraDevices.Count)
                                          : (selected == null ? 0 : 1 + extraParts.Count);

        public bool IsGrouped(int id)
        {
            if (circuits)
            {
                if (device?.id == id) return true;
                foreach (var d in extraDevices) if (d.id == id) return true;
            }
            else
            {
                if (selected?.id == id) return true;
                foreach (var p in extraParts) if (p.id == id) return true;
            }
            return false;
        }

        public void ClearGroup()
        {
            StopPointer();
            if (circuits) SelectDevice(null,false);
            else SelectPart(null,false);
        }

        // The inspector always edits the primary. A click toggles membership,
        // but dragging an existing member keeps every other member selected.
        static void Pick<T>(ref T primary,List<T> others,T item,bool multi,bool drag) where T:class
        {
            if (item == null || (!multi && !(drag && (item == primary || others.Contains(item)))))
            {
                others.Clear();
                primary = item;
            }
            else if (item == primary)
            {
                if (drag) return;
                primary = others.Count > 0 ? others[others.Count-1] : null;
                if (primary != null) others.RemoveAt(others.Count-1);
            }
            else
            {
                if (others.Remove(item) && !drag) return;
                if (primary != null) others.Add(primary);
                primary = item;
            }
        }

        void SelectPart(Part p,bool multi,bool drag = false)
        {
            Pick(ref selected,extraParts,p,multi,drag);
            bench.Select(selected);
            ShowGroup();
            dirty = true;
        }

        void SelectDevice(Device d,bool multi,bool drag = false)
        {
            if (multi || d == null) terminal = -1;
            Pick(ref device,extraDevices,d,multi,drag);
            DrawCircuit();
        }

        void ShowGroup()
        {
            if (!Editing || GroupCount < 2) markers.Hide();
            else if (circuits) markers.Show(null,extraDevices);
            else markers.Show(extraParts,null,experiment);
        }

        void BeginDrag()
        {
            if (!Editing) return;
            if (held != null)
            {
                SelectPart(held,additivePress && !lifting,!lifting);
                if (GroupCount > 1) groupDrag = new GroupDrag(experiment,held,extraParts);
                if (!held.Link || groupDrag != null) Checkpoint();
            }
            if (heldDevice != null && touchedTerminal < 0)
            {
                SelectDevice(heldDevice,additivePress,true);
                if (GroupCount > 1) groupDrag = new GroupDrag(circuit,heldDevice,extraDevices);
                Checkpoint();
            }
        }

        // Store IDs alongside each history entry. Serialized designs contain
        // new instances, so old object references must never be selected on undo.
        readonly struct EditState
        {
            public readonly string json;
            public readonly int[] ids;
            public EditState(Classroom lab,string snapshot)
            {
                json = snapshot;
                ids = new int[lab.GroupCount];
                if (ids.Length == 0) return;
                int n = 0;
                if (lab.circuits)
                {
                    foreach (var d in lab.extraDevices) ids[n++] = d.id;
                    ids[n] = lab.device.id;
                }
                else
                {
                    foreach (var p in lab.extraParts) ids[n++] = p.id;
                    ids[n] = lab.selected.id;
                }
            }
        }

        void ApplyState(EditState state)
        {
            StopPointer();
            if (circuits)
            {
                circuit = JsonUtility.FromJson<Circuit>(state.json);
                terminal = -1;
                extraDevices.Clear();
                device = null;
                foreach (int id in state.ids) Pick(ref device,extraDevices,circuit.Find(id),true,true);
                RefreshCircuit();
                dirty = true;
            }
            else
            {
                experiment = JsonUtility.FromJson<Experiment>(state.json);
                extraParts.Clear();
                selected = null;
                foreach (int id in state.ids) Pick(ref selected,extraParts,experiment.Find(id),true,true);
                ResetTrial();
            }
        }
    }
}
