using UnityEngine;

namespace Fieldlab
{
    /// <summary>Reusable tabletop crosshairs shared by both design workspaces.</summary>
    public sealed class AlignGuides
    {
        readonly Transform table;
        Transform root, x, xAligned, z, zAligned, height, foot;

        public AlignGuides(Transform table) { this.table = table; }

        public void Show(float x, float y, float z, bool alignedX, bool alignedZ, float span=0)
        {
            if (!root)
            {
                root = new GameObject("Alignment guides").transform;
                root.SetParent(table,false);
                LabArt.BuildGuides(root);
                this.x = root.Find("X");
                xAligned = root.Find("X aligned");
                this.z = root.Find("Z");
                zAligned = root.Find("Z aligned");
                height = root.Find("Height");
                foot = root.Find("Projection");
            }
            if (!root.gameObject.activeSelf) root.gameObject.SetActive(true);
            float reach=span>0 ? Mathf.Max(.1f,span*1.5f) : 1;
            Guide(this.x,xAligned,alignedX || Mathf.Abs(x) < .01f,new Vector3(x,.0017f,span>0?z:0),new Vector3(1,1,reach));
            Guide(this.z,zAligned,alignedZ || Mathf.Abs(z) < .01f,new Vector3(span>0?x:0,.0019f,z),new Vector3(reach,1,1));
            bool lifted = y > .006f;
            if (height.gameObject.activeSelf != lifted) height.gameObject.SetActive(lifted);
            height.localPosition = new Vector3(x,0,z);
            height.localScale = new Vector3(1,Mathf.Max(y,.001f),1);
            foot.localPosition = new Vector3(x,.0024f,z);
        }

        static void Guide(Transform track, Transform aligned, bool near, Vector3 position, Vector3 scale)
        {
            if (aligned.gameObject.activeSelf != near) aligned.gameObject.SetActive(near);
            if (track.gameObject.activeSelf == near) track.gameObject.SetActive(!near);
            var line=near ? aligned : track;
            line.localPosition=position;
            line.localScale=scale;
        }

        public void Hide()
        {
            if (root && root.gameObject.activeSelf) root.gameObject.SetActive(false);
        }
    }

    public static partial class LabArt
    {
        internal static void BuildGuides(Transform root)
        {
            var blue = new Finish(0x1762EB,.18f,0,72);
            var green = new Finish(0x009869,.18f,0,86);
            var gold = new Finish(0xF19E18,.21f,0,78);
            var reference = new Builder();
            foreach (int axis in new[]{0,1})
            {
                // Alignment on X means equal X coordinates, so its line runs along Z.
                float span = axis == 0 ? .42f : .79f;
                Vector3 d = axis == 0 ? Z : X;
                string label = axis == 0 ? "X" : "Z";
                var baseLine = new Builder();
                var snapped = new Builder();
                foreach (int s in Sides)
                {
                    for (float p = 0; p < span - .004f; p += .032f)
                    {
                        var from = d * (s * p);
                        var to = d * (s * Mathf.Min(span,p + .020f));
                        baseLine.Line(from,to,.004f,Y,blue);
                        reference.Line(from + Y * .00085f,to + Y * .00085f,.0026f,Y,0x768DA4);
                    }
                    snapped.Line(Vector3.zero,d * (s * span),.0048f,Y,green);
                    baseLine.Dot(d * (s * span),Y,.007f,blue);
                    snapped.Dot(d * (s * span),Y,.008f,green);
                }
                baseLine.Bake(root,label,cast:false);
                snapped.Bake(root,label + " aligned",cast:false);
            }
            reference.Dot(.0011f * Y,Y,.009f,Navy,16);
            reference.Bake(root,"Table center",cast:false);
            var plumb = new Builder();
            plumb.Taper(Vector3.zero,Y,.0026f,.0026f,gold,10);
            plumb.Bake(root,"Height",cast:false);
            var foot = new Builder();
            foot.Dot(Vector3.zero,Y,.0105f,Navy,20);
            foot.Dot(.0003f * Y,Y,.007f,gold,20);
            foot.Bake(root,"Projection",cast:false);
        }
    }
}
