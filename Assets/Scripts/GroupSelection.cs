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

        void Nudge(float x,float z)
        {
            if (GroupCount==0) return;
            string before=Snapshot();
            if (circuits)
            {
                new GroupDrag(circuit,device,extraDevices).Move(device.x+x,device.z+z,false);
                DrawCircuit();
            }
            else
            {
                if (GroupCount==1 && !selected.Link) experiment.Move(selected,selected.x+x,selected.z+z);
                else new GroupDrag(experiment,selected,extraParts).Move(selected.x+x,selected.z+z,false);
                bench.Arrange();
                ShowGroup();
            }
            if (Snapshot()!=before) Remember(before);
            dirty=true;
        }

        // Carry loads and supported bodies. A connector is copied only when
        // both endpoints are included, so copies never depend on the original.
        List<Part> MechanicalMembers()
        {
            var members=new HashSet<int>();
            foreach(var p in experiment.parts)
                if(!p.Link && (IsGrouped(p.id) || IsGrouped(p.support))) members.Add(p.id);
            foreach(var p in experiment.parts)
                if(members.Contains(p.mount)) members.Add(p.id);
            return experiment.parts.FindAll(p=>members.Contains(p.id) ||
                (p.Link && members.Contains(p.a) && members.Contains(p.b)));
        }

        public void RotateSelection(int degrees,bool live=false)
        {
            if (!Editing || GroupCount==0) return;
            var rotation=Quaternion.Euler(0,degrees,0);
            Vector3 pivot=Vector3.zero;
            Vector3 Target(float x,float z) => pivot+rotation*(new Vector3(x,0,z)-pivot);
            int Angle(int yaw) => (yaw+degrees+360)%360;
            if (circuits)
            {
                var members=circuit.parts.FindAll(d=>IsGrouped(d.id));
                foreach(var d in members) pivot+=new Vector3(d.x,0,d.z);
                pivot/=members.Count;
                foreach(var d in members)
                {
                    Vector3 to=Target(d.x,d.z);
                    if (Mathf.Abs(to.x)>Circuit.CanvasLimit || Mathf.Abs(to.z)>Circuit.CanvasLimit ||
                        circuit.parts.Exists(q=>!IsGrouped(q.id) && q.Overlaps(to.x,to.z,Angle(d.yaw),d)))
                    {
                        Notify("Move the selection to give it room to rotate.");
                        return;
                    }
                }
                if (!live) Checkpoint();
                foreach(var d in members)
                {
                    Vector3 to=Target(d.x,d.z);
                    d.x=to.x; d.z=to.z; d.yaw=Angle(d.yaw);
                }
                DrawCircuit(!live);
            }
            else
            {
                var members=MechanicalMembers();
                members.RemoveAll(p=>p.Link || p.mount!=0);
                if (members.Count==0) return;
                foreach(var p in members) pivot+=new Vector3(p.x,0,p.z);
                pivot/=members.Count;
                foreach(var p in members)
                {
                    Vector3 to=Target(p.x,p.z);
                    var q=p.Copy();
                    q.x=to.x; q.z=to.z; q.yaw=Angle(q.yaw);
                    if (!Inside(q)) { Notify("Move the selection to give it room to rotate."); return; }
                }
                Checkpoint();
                foreach(var p in members)
                {
                    Vector3 to=Target(p.x,p.z);
                    p.x=to.x; p.z=to.z; p.yaw=Angle(p.yaw);
                }
                experiment.Layout();
                bench.Arrange();
                ShowGroup();
                dirty=true;
            }
        }

        bool Inside(Part p)
        {
            if(Mathf.Abs(p.x)>Experiment.CanvasLimit || Mathf.Abs(p.z)>Experiment.CanvasLimit) return false;
            if (!experiment.rails) return true;
            var shape=new Part.Shape(p);
            return Mathf.Abs(shape.center.x)+shape.Radius(Vector3.right)<=.8f &&
                Mathf.Abs(shape.center.z)+shape.Radius(Vector3.forward)<=.43f;
        }

        public void Duplicate()
        {
            if (!Editing || GroupCount==0) return;
            bool copied=circuits ? CopyDevices() : CopyPieces();
            if (copied && !ar.IsAR) Focus();
        }

        bool CopyDevices()
        {
            var group=circuit.parts.FindAll(d=>IsGrouped(d.id));
            var wires=circuit.wires.FindAll(w=>IsGrouped(w.a/2) && IsGrouped(w.b/2));
            if (group.Count+circuit.parts.Count>Circuit.Limit || wires.Count+circuit.wires.Count>240)
            {
                Notify("This copy would exceed 40 components or 240 wires.");
                return false;
            }
            bool Fits(Vector2 shift)
            {
                foreach(var d in group)
                {
                    float x=d.x+shift.x,z=d.z+shift.y;
                    if(Mathf.Abs(x)>Circuit.CanvasLimit || Mathf.Abs(z)>Circuit.CanvasLimit ||
                        circuit.parts.Exists(q=>q.Overlaps(x,z,d.yaw,d))) return false;
                }
                return true;
            }
            var directions=new[]{Vector2.right,-Vector2.up,Vector2.up,-Vector2.right};
            for(int i=0;i<120;i++)
            foreach(var dir in directions)
            {
                var shift=dir*(.18f+.04f*i);
                if (!Fits(shift)) continue;
                Checkpoint();
                var clones=new Dictionary<int,Device>();
                int id=1;
                foreach(var d in group)
                {
                    while(circuit.Find(id)!=null) id++;
                    var q=new Device(id++,d.kind,d.x+shift.x,d.z+shift.y,d.yaw) {
                        closed=d.closed,value=d.value,scaleX=d.scaleX,scaleY=d.scaleY,scaleZ=d.scaleZ
                    };
                    clones.Add(d.id,q);
                    circuit.parts.Add(q);
                }
                int Socket(int key) => 2*clones[key/2].id+(key&1);
                foreach(var wire in wires)
                    circuit.wires.Add(new Lead { a=Socket(wire.a), b=Socket(wire.b) });
                terminal=-1;
                device=clones[device.id];
                for(int j=0;j<extraDevices.Count;j++) extraDevices[j]=clones[extraDevices[j].id];
                RefreshCircuit();
                dirty=true;
                return true;
            }
            Notify("Make room for a copy near these components.");
            return false;
        }

        bool CopyPieces()
        {
            var group=MechanicalMembers();
            if (group.Count==0) { Notify("Select both endpoints to copy a connector."); return false; }
            if (group.Count+experiment.parts.Count>Experiment.Limit)
            {
                Notify("This copy would exceed 80 pieces.");
                return false;
            }
            var bounds=new Bounds(group[0].Center,Vector3.zero);
            foreach(var p in group)
            {
                if (p.Link) continue;
                var half=new Vector3(p.SizeX,0,p.SizeZ)*.5f;
                bounds.Encapsulate(p.Center-half);
                bounds.Encapsulate(p.Center+half);
            }
            bool Fits(Vector3 shift)
            {
                foreach(var p in group)
                {
                    if (p.Link) continue;
                    var q=p.Copy();
                    q.x+=shift.x; q.z+=shift.z;
                    if(!Inside(q)) return false;
                    var shape=new Part.Shape(q);
                    foreach(var other in experiment.parts)
                    {
                        if(other.Link) continue;
                        // Reserve a clear footprint even above existing support
                        // planes, to avoid accidentally re-seating a copy.
                        if(Mathf.Abs(shape.center.x-other.Center.x)<.5f*(q.SizeX+other.SizeX)+.005f &&
                           Mathf.Abs(shape.center.z-other.Center.z)<.5f*(q.SizeZ+other.SizeZ)+.005f) return false;
                    }
                }
                return true;
            }
            var dx=Vector3.right*(Mathf.Ceil(bounds.size.x*100)*.01f+.04f);
            var dz=Vector3.forward*(Mathf.Ceil(bounds.size.z*100)*.01f+.04f);
            var directions=bounds.size.x<bounds.size.z ? new[]{dx,dz,-dx,-dz} : new[]{dz,dx,-dz,-dx};
            for(int i=1;i<=12;i++)
            foreach(var dir in directions)
            {
                var shift=dir*i;
                if (!Fits(shift)) continue;
                Checkpoint();
                var clones=new Dictionary<int,Part>();
                int id=1;
                foreach(var p in group)
                {
                    while(experiment.Find(id)!=null) id++;
                    var q=p.Copy();
                    q.id=id++; q.x+=shift.x; q.z+=shift.z;
                    clones.Add(p.id,q);
                    experiment.parts.Add(q);
                }
                int Remap(int key) => clones.TryGetValue(key,out var q) ? q.id : 0;
                foreach(var q in clones.Values)
                {
                    q.mount=Remap(q.mount); q.support=Remap(q.support);
                    q.a=Remap(q.a); q.b=Remap(q.b);
                }
                var picked=group.FindAll(p=>IsGrouped(p.id));
                selected=clones.TryGetValue(selected.id,out var copied) ? copied : clones[picked[0].id];
                extraParts.Clear();
                foreach(var p in picked)
                    if (clones[p.id]!=selected) extraParts.Add(clones[p.id]);
                ResetTrial();
                return true;
            }
            Notify("Make room for a copy near this equipment.");
            return false;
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
