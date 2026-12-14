using UnityEngine;

namespace Fieldlab
{
    public static partial class LabArt
    {
        /// <summary>
        /// Draw a connection in table coordinates. The same mesh is transformed
        /// on subsequent frames. Only the cord needs to change its curvature.
        /// </summary>
        public static void Link(Transform parent, Part part, Vector3 a, Vector3 b,
            Quaternion firstRotation, bool selected = false, float hingeHalf = .095f)
        {
            if (part.kind == Kind.Rope)
            {
                DrawRope(parent, part.length, a, b, selected);
                return;
            }
            bool hinge = part.kind == Kind.Hinge;
            if (parent.childCount == 0) BuildLink(parent, part.kind);
            var highlight = parent.Find("Link collars");
            if (highlight != null && highlight.gameObject.activeSelf != selected)
                highlight.gameObject.SetActive(selected);

            Vector3 delta = b - a;
            parent.localPosition = hinge ? a : (a + b) * .5f;
            parent.localRotation = hinge ? firstRotation : delta.sqrMagnitude > .0000001f
                ? Quaternion.FromToRotation(Z, delta.normalized) : Quaternion.identity;
            // Only the graphic of a connector is stretched. Body dimensions, pivots,
            // collision geometry and the joint rest lengths remain independent.
            parent.localScale = V(1, 1, hinge ? hingeHalf / .095f : Mathf.Max(.001f, delta.magnitude) / .25f);
        }

        static void BuildLink(Transform parent, Kind kind)
        {
            var b = new Builder();
            var marker = new Builder();
            var glow = new Finish(0x12EAE1,.31f,0,175);
            if (kind == Kind.Hinge)
            {
                b.Disk(Vector3.zero,.013f,.18f,Violet,.0015f,24,true);
                foreach (int s in Sides)
                {
                    var d = s * Z;
                    b.Disk(.081f * d,.021f,.017f,Violet,.002f,28,true);
                    b.Disk(.090f * d,.016f,.003f,Lilac,.0005f,24,true);
                    b.Disk(.093f * d,.010f,.004f,Nickel,.0007f,16,true);
                    b.Dot(.0953f * d,d,.005f,Dark,6);
                    marker.Disk(.081f * d,.024f,.006f,glow,.001f,24,true);
                }
            }
            else
            {
                bool spring = kind == Kind.Spring;
                if (spring)
                {
                    b.Coil(Vector3.zero,.014f,.00275f, new Finish(Red,.54f,.17f),9,.209f);
                    foreach (int s in Sides)
                    {
                        var pivot = .1045f * s * Z;
                        b.Taper(pivot,pivot + .014f * X,.0028f,.0028f,Red,8);
                        b.Disk(.114f * s * Z,.0045f,.022f,Steel,.0007f,12,true);
                    }
                }
                else
                {
                    b.Disk(Vector3.zero,.0055f,.25f, Chrome,.001f,16,true);
                    b.Disk(-.031f * Z,.0085f,.159f,0x07B6CE,.0015f,20,true);
                    b.Disk(.048f * Z,.010f,.014f,Navy,.001f,20,true);
                    b.Disk(.085f * Z,.006f,.006f,Mint,.0008f,16,true);
                }
                foreach (int s in Sides)
                {
                    b.Disk(.118f * s * Z,.0095f,.014f,Navy,.001f,16,true);
                    marker.Coil(.025f * s * Z,spring ? .022f : .015f,.0021f,glow);
                }
            }
            b.Bake(parent,kind.ToString());
            marker.Bake(parent,"Link collars",cast:false);
        }

        // A visual approximation of a loose string. Its midpoint first sags
        // down, then curls sideways when the tabletop limits the available drop.
        // The picker uses this same curve. The physics constraint stays massless.
        public static Vector3 RopeSag(Vector3 a, Vector3 b, float length)
        {
            Vector3 v = b - a;
            float excess = length * length - v.sqrMagnitude;
            if (length <= 0 || excess <= 0) return Vector3.zero;
            float sag = .45f * Mathf.Sqrt(excess);
            var axis = v.sqrMagnitude > .0000001f ? v.normalized : X;
            var down = Vector3.ProjectOnPlane(-Y, axis);
            if (down.sqrMagnitude < .000001f) return sag * Z;
            down.Normalize();
            float room = Mathf.Max(0, Mathf.Min(a.y,b.y) - .004f) / Mathf.Max(.001f,-down.y);
            float drop = Mathf.Min(room,sag);
            return drop * down + Mathf.Sqrt(Mathf.Max(0,sag*sag-drop*drop)) * Vector3.Cross(axis,down);
        }

        static void DrawRope(Transform parent, float length, Vector3 a, Vector3 b, bool selected)
        {
            const int segments = 20;
            if (!parent.TryGetComponent<LineRenderer>(out var rope))
            {
                rope = parent.gameObject.AddComponent<LineRenderer>();
                rope.sharedMaterial = Paint;
                rope.useWorldSpace = false;
                rope.generateLightingData = true;
                rope.numCornerVertices = 2;
                rope.numCapVertices = 3;
                rope.positionCount = segments + 1;
            }
            rope.widthMultiplier = selected ? .009f : .006f;
            rope.startColor = rope.endColor = selected ? new Color32(21,225,222,128) : new Color32(237,161,32,36);
            Vector3 sag = RopeSag(a,b,length);
            for (int j = 0; j <= segments; ++j)
            {
                float t = j / (float)segments;
                rope.SetPosition(j, Vector3.Lerp(a,b,t) + (4*t*(1-t))*sag);
            }
        }

        /// <summary>World velocity of the selected body. The arrow is anchored
        /// just outside its oriented bounds and follows the instantaneous direction.</summary>
        public static void Velocity(Transform marker, Part part, Vector3 velocity)
        {
            const string name = "Velocity";
            var arrow = marker.Find(name);
            float speed = velocity.magnitude;
            if (speed < .025f || part.locked)
            {
                if (arrow != null && arrow.gameObject.activeSelf) arrow.gameObject.SetActive(false);
                return;
            }
            if (arrow == null)
            {
                var b = new Builder();
                var accent = new Finish(0x863AFF,.36f,0,96);
                b.Disk(.039f * Z,.0045f,.078f,accent,.0008f,12,true);
                b.Dot(.075f * Z,-Z,.014f,0x4A1EBA,16);
                b.Taper(.075f * Z,.11f * Z,.014f,.0005f,accent,16);
                b.Bake(marker,name,cast:false);
                arrow = marker.Find(name);
            }
            if (!arrow.gameObject.activeSelf) arrow.gameObject.SetActive(true);
            Vector3 d = marker.InverseTransformDirection(velocity / speed);
            float outside = .5f * Mathf.Min(part.Length / Mathf.Max(.001f,Mathf.Abs(d.x)),
                Mathf.Min(part.Height / Mathf.Max(.001f,Mathf.Abs(d.y)),
                    part.Width / Mathf.Max(.001f,Mathf.Abs(d.z))));
            arrow.localPosition = .5f * part.Height * Y + (outside + .014f) * d;
            arrow.localRotation = Quaternion.FromToRotation(Z,d);
            arrow.localScale = V(1,1,Mathf.Clamp(.45f + speed * .62f,.45f,2.25f)) / Mathf.Max(part.scale,.5f);
        }
    }
}
