using System.Collections.Generic;
using UnityEngine;

namespace Fieldlab
{
    // One rigid translation in table coordinates. Compute travel limits for
    // the whole group first so that meeting a rail never compresses the layout.
    internal sealed class GroupDrag
    {
        readonly Experiment design;
        readonly Circuit circuit;
        readonly HashSet<int> moving = new HashSet<int>();
        readonly Dictionary<int,Vector2> origin = new Dictionary<int,Vector2>();
        readonly List<Part> initial = new List<Part>();
        readonly Vector2 handle;
        float left = float.NegativeInfinity, right = float.PositiveInfinity;
        float back = float.NegativeInfinity, front = float.PositiveInfinity;
        Vector2 accepted;

        public GroupDrag(Experiment e, Part primary, List<Part> others)
        {
            design = e;
            handle = new Vector2(primary.x,primary.z);
            moving.Add(primary.id);
            foreach (var p in others) moving.Add(p.id);
            // Carry objects resting on the selected surfaces, then the loads
            // mounted on those objects. Link geometry follows its endpoints.
            foreach (var p in e.parts)
                if (moving.Contains(p.support)) moving.Add(p.id);
            foreach (var p in e.parts)
                if (moving.Contains(p.mount)) moving.Add(p.id);
            foreach (var p in e.parts)
            {
                initial.Add(p.Copy());
                if (!moving.Contains(p.id) || p.Link) continue;
                Limit(p.x,p.z,Experiment.CanvasLimit,Experiment.CanvasLimit);
                if (!e.rails || p.free) continue;
                var box = new Part.Shape(p);
                Limit(box.center.x,box.center.z,.798f-box.Radius(Vector3.right),.428f-box.Radius(Vector3.forward));
            }
        }

        public GroupDrag(Circuit c, Device primary, List<Device> others)
        {
            circuit = c;
            handle = new Vector2(primary.x,primary.z);
            moving.Add(primary.id);
            foreach (var d in others) moving.Add(d.id);
            foreach (var d in c.parts)
            {
                if (!moving.Contains(d.id)) continue;
                origin.Add(d.id,new Vector2(d.x,d.z));
                Limit(d.x,d.z,Circuit.CanvasLimit,Circuit.CanvasLimit);
            }
        }

        void Limit(float x,float z,float rx,float rz)
        {
            left = Mathf.Max(left,-rx-x); right = Mathf.Min(right,rx-x);
            back = Mathf.Max(back,-rz-z); front = Mathf.Min(front,rz-z);
        }

        public void Move(float goalX,float goalZ,bool grid)
        {
            if (grid)
            {
                goalX = Mathf.Round(goalX*100)*.01f;
                goalZ = Mathf.Round(goalZ*100)*.01f;
            }
            var delta = new Vector2(left <= right ? Mathf.Clamp(goalX-handle.x,left,right) : 0,
                back <= front ? Mathf.Clamp(goalZ-handle.y,back,front) : 0);
            if (Try(delta) || Try(new Vector2(delta.x,accepted.y)) || Try(new Vector2(accepted.x,delta.y))) return;
            if (design != null) Arrange(accepted);
        }

        bool Try(Vector2 delta)
        {
            if (circuit != null)
            {
                foreach (var d in circuit.parts)
                {
                    if (!origin.TryGetValue(d.id,out var start)) continue;
                    var target = start+delta;
                    foreach (var q in circuit.parts)
                        if (!moving.Contains(q.id) && q.Overlaps(target.x,target.y,d.yaw,d)) return false;
                }
                foreach (var d in circuit.parts)
                {
                    if (!origin.TryGetValue(d.id,out var start)) continue;
                    d.x = start.x+delta.x; d.z = start.y+delta.y;
                }
            }
            else
            {
                Arrange(delta);
                // A nearby ramp or new mount can snap a piece sideways.
                // Reject that step instead of distorting the other offsets.
                for (int i=0; i<initial.Count; i++)
                {
                    var p = design.parts[i];
                    if (p.Link || !moving.Contains(p.id)) continue;
                    if (Mathf.Abs(p.x-(initial[i].x+delta.x))>.0001f ||
                        Mathf.Abs(p.z-(initial[i].z+delta.y))>.0001f) return false;
                }
            }
            accepted = delta;
            return true;
        }

        void Arrange(Vector2 delta)
        {
            for (int i=0; i<initial.Count; i++)
            {
                var p = design.parts[i];
                var start = initial[i];
                if (p.Link) continue;
                bool move = moving.Contains(p.id);
                p.x = start.x + (move ? delta.x : 0);
                p.z = start.z + (move ? delta.y : 0);
                p.mount = move && !moving.Contains(start.mount) ? 0 : start.mount;
                p.yaw = start.yaw;
                p.roll = start.roll;
            }
            design.Layout();
        }
    }
}
