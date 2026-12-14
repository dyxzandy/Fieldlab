using System.Collections.Generic;
using UnityEngine;
using Object = UnityEngine.Object;

namespace Fieldlab
{
    /// <summary>Secondary selections only. The primary selection and its velocity
    /// arrow remain under the control of Bench or CircuitArt.</summary>
    public sealed class GroupMarkers
    {
        sealed class Marker
        {
            public Transform root;
            public Vector3 size;
            public Kind kind;
            public bool device;
        }

        readonly List<Marker> markers = new List<Marker>();
        readonly Transform table;
        Transform root;
        int used;

        public GroupMarkers(Transform table) { this.table = table; }

        public void Show(List<Part> parts, List<Device> devices) => Show(parts,devices,null);

        public void Show(List<Part> parts, List<Device> devices, Experiment design)
        {
            int previous = used;
            used = 0;
            if (parts != null)
            {
                foreach (Part part in parts)
                {
                    if (part == null) continue;
                    if (part.Link)
                    {
                        var all = design != null ? design.parts : parts;
                        Part a = null, b = null;
                        foreach (var endpoint in all)
                        {
                            if (endpoint.id == part.a) a = endpoint;
                            if (endpoint.id == part.b) b = endpoint;
                        }
                        if (a != null && b != null) Connector(part,a,b);
                        continue;
                    }
                    var dims = new Vector3(part.Length,part.Height,part.Width) * part.scale;
                    Place(part.kind,dims,part.Position,part.Rotation,false);
                }
            }
            if (devices != null)
            {
                foreach (Device d in devices)
                {
                    if (d == null) continue;
                    Place(default,new Vector3(.27f*d.scaleX,.02f*d.scaleY,.15f*d.scaleZ),new Vector3(d.x,0,d.z),
                        Quaternion.AngleAxis(d.yaw,Vector3.up),true);
                }
            }
            for (int j = used; j < previous; ++j) markers[j].root.gameObject.SetActive(false);
            if (root && root.gameObject.activeSelf != (used > 0)) root.gameObject.SetActive(used > 0);
        }

        void Connector(Part link, Part a, Part b)
        {
            if (link.kind == Kind.Hinge)
            {
                Place(link.kind,Vector3.zero,a.Center,a.Rotation,false);
                return;
            }
            Vector3 delta = b.Center - a.Center;
            Vector3 mid = .5f * (a.Center + b.Center);
            if (link.kind == Kind.Rope) mid += LabArt.RopeSag(a.Center,b.Center,link.length);
            var facing = delta.sqrMagnitude > .000001f ?
                Quaternion.FromToRotation(Vector3.forward,delta.normalized) : Quaternion.identity;
            Place(link.kind,Vector3.zero,mid,facing,false);
        }

        // Reuse the same meshes on every drag frame. A change in size or marker
        // style only invalidates the corresponding slot.
        void Place(Kind kind, Vector3 size, Vector3 position, Quaternion rotation, bool device)
        {
            if (!root)
            {
                root = new GameObject("Additional selections").transform;
                root.SetParent(table,false);
            }
            if (used == markers.Count) markers.Add(new Marker());
            Marker slot = markers[used++];
            if (!slot.root || slot.size != size || slot.kind != kind || slot.device != device)
            {
                if (slot.root)
                {
                    slot.root.gameObject.SetActive(false);
                    Object.Destroy(slot.root.gameObject);
                }
                slot.root = new GameObject("Secondary selection").transform;
                slot.root.SetParent(root,false);
                slot.kind = kind;
                slot.size = size;
                slot.device = device;
                LabArt.GroupOutline(slot.root,kind,size,device);
            }
            if (!slot.root.gameObject.activeSelf) slot.root.gameObject.SetActive(true);
            slot.root.localPosition = position;
            slot.root.localRotation = rotation;
        }

        public void Hide()
        {
            if (root && root.gameObject.activeSelf) root.gameObject.SetActive(false);
        }
    }

    public static partial class LabArt
    {
        internal static void GroupOutline(Transform root,Kind kind,Vector3 size,bool device)
        {
            var b = new Builder();
            var blue = new Finish(0x4477CA,.28f,0,65);
            if (!device && kind >= Kind.Spring && kind <= Kind.Hinge)
            {
                // The link itself keeps its original material and geometry.
                float radius = kind == Kind.Spring ? .022f : kind == Kind.Hinge ? .024f :
                    kind == Kind.Rope ? .009f : .014f;
                foreach (int s in Sides)
                    b.Disk(s * (kind == Kind.Hinge ? .081f : .011f) * Z,radius,.006f,blue,.001f,16,true);
            }
            else
            {
                float dx = .5f * size.x + .009f, dz = .5f * size.z + .009f;
                bool upright = !device && kind != Kind.Ramp && size.y >= .032f;
                float leg = Mathf.Min(.032f, .55f * Mathf.Min(dx,dz));
                foreach (int s in Sides)
                foreach (int t in Sides)
                {
                    var corner = V(s * dx,.004f,t * dz);
                    b.Bar(corner,corner - s * leg * X,.005f,blue);
                    b.Bar(corner,corner - t * leg * Z,.005f,blue);
                    if (!upright) continue;
                    b.Bar(corner,corner + Y * Mathf.Min(.016f,.30f * size.y),.005f,blue);
                    var top = V(corner.x,size.y + .005f,corner.z);
                    b.Bar(top,top - s * leg * .6f * X,.004f,blue);
                    b.Bar(top,top - t * leg * .6f * Z,.004f,blue);
                }
            }
            b.Bake(root,"Group marker",cast:false);
        }
    }
}
