using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    // Local dimensions in tabletop metres. The frozen start frame prevents
    // cumulative drift as the selected mesh is rebuilt during a drag.
    internal readonly struct Footprint
    {
        public readonly Vector3 origin, u, v, normal;
        public readonly Vector2 size, padding, arms;
        public readonly float baseY;
        public readonly bool centered;

        public Footprint(Part p)
        {
            var q=p.Rotation;
            origin=p.Position;
            u=q*Vector3.right; v=q*Vector3.forward; normal=q*Vector3.up;
            size=new Vector2(p.Length,p.Width)*p.scale;
            bool tall=p.kind!=Kind.Ramp && p.Height>.020f;
            padding=new Vector2(1,1)*((tall?.009f:.014f)*p.scale);
            float leg=tall ? Mathf.Min(.028f,.28f*Mathf.Min(p.Length,p.Width)) :
                Mathf.Min(.042f,(p.Width*.5f+.014f)*.54f);
            arms=new Vector2(leg,leg)*p.scale;
            baseY=(tall?.0035f:.004f)*p.scale;
            centered=p.mount!=0;
        }

        public Footprint(Device d)
        {
            var q=Quaternion.Euler(0,d.yaw,0);
            origin=new Vector3(d.x,0,d.z);
            u=q*Vector3.right; v=q*Vector3.forward; normal=Vector3.up;
            size=new Vector2(.27f*d.scaleX,.15f*d.scaleZ);
            padding=new Vector2(.008f*d.scaleX,.008f*d.scaleZ);
            arms=new Vector2(.048f*d.scaleX,.037f*d.scaleZ);
            baseY=.003f*d.scaleY;
            centered=false;
        }

        public static float X(int i) => (i&1)==0 ? -1 : 1;
        public static float Z(int i) => (i&2)==0 ? -1 : 1;
        public Vector3 Corner(int i) => origin+normal*baseY+
            u*((size.x*.5f+padding.x)*X(i))+v*((size.y*.5f+padding.y)*Z(i));

        public Vector3 Center(int i,Vector2 next) => centered ? origin :
            origin + .5f*(u*((next.x-size.x)*X(i))+v*((next.y-size.y)*Z(i)));

        public Vector2 Dimensions(int i,Vector3 travel,Part p)
        {
            float factor=centered?2:1;
            float dx=Vector3.Dot(travel,u)*X(i)*factor;
            float dz=Vector3.Dot(travel,v)*Z(i)*factor;
            if(p==null)
            {
                // The marker's outer padding scales along with its base.
                dx*=size.x/(size.x+padding.x);
                dz*=size.y/(size.y+padding.y);
                return new Vector2(Mathf.Clamp(size.x+dx,.27f*.5f,.27f*2.5f),
                                   Mathf.Clamp(size.y+dz,.15f*.5f,.15f*2.5f));
            }
            // Dragging a circular footprint adjusts a single diameter.
            if(p.RoundBase) dx=(dx+dz)*.5f;
            float l=Mathf.Clamp(size.x+dx,p.MinLength*p.scale,p.MaxLength*p.scale);
            float w=p.RoundBase?l:Mathf.Clamp(size.y+dz,.5f*p.BaseWidth*p.scale,3*p.BaseWidth*p.scale);
            return new Vector2(l,w);
        }
    }

    public sealed partial class Classroom
    {
        CornerDrag corner;
        // Free stretch is the default for both workspaces. The Size panel
        // can lock the current proportions for subsequent corner drags.
        internal bool proportionalCorners = false;
        internal bool CanResize => Editing && GroupCount==1 && !Multi && !hand && !lifting &&
            (ar.IsAR || NavigationTool==0) && !ar.IsPlacing && !ar.TrackingLost &&
            (circuits ? terminal<0 && touchedTerminal<0 : !selected.Link);
        internal Footprint Outline => circuits ? new Footprint(device) : new Footprint(selected);
        internal int DraggedCorner => corner!=null && dragging ? corner.index : -1;

        sealed class CornerDrag
        {
            internal readonly int index;
            internal readonly Footprint frame;
            internal readonly Part part;
            internal readonly Device component;
            internal readonly Device probe;
            internal readonly Plane plane;
            internal readonly Vector3 start;
            internal readonly bool projected, proportional;
            internal readonly float initialScale, minRatio, maxRatio;
            internal bool saved;

            internal CornerDrag(Classroom lab,int index,Ray ray)
            {
                this.index=index;
                frame=lab.Outline;
                part=lab.circuits ? null : lab.selected;
                component=lab.circuits ? lab.device : null;
                proportional=lab.proportionalCorners;
                if (lab.circuits)
                {
                    probe=new Device();
                    initialScale=component.scaleY;
                    minRatio=.5f/Mathf.Min(component.scaleX,component.scaleY,component.scaleZ);
                    maxRatio=2.5f/Mathf.Max(component.scaleX,component.scaleY,component.scaleZ);
                }
                else
                {
                    initialScale=part.scale;
                    minRatio=.25f/initialScale;
                    maxRatio=3f/initialScale;
                }
                var table=lab.bench.table;
                plane=new Plane(table.TransformDirection(frame.normal),table.TransformPoint(frame.Corner(index)));
                if ((part==null || !part.RoundBase) && Mathf.Abs(Vector3.Dot(plane.normal,ray.direction))>.12f &&
                    plane.Raycast(ray,out float t))
                {
                    projected=true;
                    start=table.InverseTransformPoint(ray.GetPoint(t));
                }
            }

            internal Vector2 ProportionalSize(Classroom lab,Vector2 pixel)
            {
                var camera=lab.ar.View;
                var table=lab.bench.table;
                // The opposite physical corner stays fixed. A mounted mass
                // instead expands around its attachment point.
                Vector3 anchor=frame.Center(index,Vector2.zero);
                Vector3 start=camera.WorldToScreenPoint(table.TransformPoint(anchor));
                Vector3 end=camera.WorldToScreenPoint(table.TransformPoint(frame.Corner(index)));
                Vector2 direction=end-start;
                // In an edge view a diagonal may be foreshortened to a point.
                // A projected single edge remains usable in this case.
                if (direction.sqrMagnitude<16)
                {
                    Vector2 width=camera.WorldToScreenPoint(table.TransformPoint(anchor+
                        frame.v*(frame.size.y*Footprint.Z(index))))-start;
                    Vector2 length=camera.WorldToScreenPoint(table.TransformPoint(anchor+
                        frame.u*(frame.size.x*Footprint.X(index))))-start;
                    direction=length.sqrMagnitude>width.sqrMagnitude?length:width;
                    start.z=end.z;
                }
                float projectedRatio=1+Vector2.Dot(pixel-lab.down,direction)/Mathf.Max(16,direction.sqrMagnitude);
                float ratio=projectedRatio;
                if (!camera.orthographic && projectedRatio>0)
                {
                    // Invert perspective along the fixed diagonal.
                    float depth=end.z + projectedRatio*(start.z-end.z);
                    ratio=depth>.00001f ? projectedRatio*start.z/depth : maxRatio;
                }
                return frame.size*Mathf.Clamp(ratio,minRatio,maxRatio);
            }

            internal bool Travel(Classroom lab,Vector2 pixel,out Vector3 delta)
            {
                var camera=lab.ar.View;
                var table=lab.bench.table;
                if(projected)
                {
                    var ray=camera.ScreenPointToRay(pixel);
                    delta=Vector3.zero;
                    if(Mathf.Abs(Vector3.Dot(plane.normal,ray.direction))<.03f || !plane.Raycast(ray,out float t)) return false;
                    delta=table.InverseTransformPoint(ray.GetPoint(t))-start;
                    return true;
                }
                // A round item follows the projected diagonal. From an
                // edge-on view other shapes follow the more visible axis.
                Vector3 at=table.TransformPoint(frame.Corner(index));
                Vector2 screen=camera.WorldToScreenPoint(at);
                float step=(camera.transform.position-at).magnitude*.001f;
                Vector2 a=(Vector2)camera.WorldToScreenPoint(at+table.TransformDirection(frame.u)*step)-screen;
                Vector2 b=(Vector2)camera.WorldToScreenPoint(at+table.TransformDirection(frame.v)*step)-screen;
                bool along=a.sqrMagnitude>b.sqrMagnitude;
                Vector2 axis=along?a:b;
                Vector3 direction=along?frame.u:frame.v;
                if(part!=null && part.RoundBase)
                {
                    var diagonal=a*Footprint.X(index)+b*Footprint.Z(index);
                    if(diagonal.sqrMagnitude>axis.sqrMagnitude*.04f)
                    {
                        axis=diagonal;
                        direction=frame.u*Footprint.X(index)+frame.v*Footprint.Z(index);
                    }
                }
                delta=direction*(step*Vector2.Dot(pixel-lab.down,axis)/Mathf.Max(.000001f,axis.sqrMagnitude));
                return true;
            }
        }

        void DragCorner(Vector2 pixel)
        {
            var drag=corner;
            if (!CanResize || drag.part!=(circuits?null:selected) || drag.component!=(circuits?device:null))
            {
                StopPointer();
                return;
            }
            var frame=drag.frame;
            Vector2 next;
            if (drag.proportional) next=drag.ProportionalSize(this,pixel);
            else if (drag.Travel(this,pixel,out var delta)) next=frame.Dimensions(drag.index,delta,drag.part);
            else return;
            var current=Outline.size;
            if(circuits)
            {
                // Don't relocate a device when the moving edge reaches a
                // neighbour. Clip this step to the largest clear footprint.
                bool Fits(Vector2 trial)
                {
                    var c=frame.Center(drag.index,trial);
                    if(Mathf.Abs(c.x)>Circuit.CanvasLimit || Mathf.Abs(c.z)>Circuit.CanvasLimit) return false;
                    drag.probe.scaleX=trial.x/.27f; drag.probe.scaleZ=trial.y/.15f;
                    foreach(var other in circuit.parts)
                        if(other!=device && other.Overlaps(c.x,c.z,device.yaw,drag.probe)) return false;
                    return true;
                }
                if(!Fits(next))
                {
                    Vector2 lo=current,hi=next;
                    for(int j=0;j<12;j++)
                    {
                        var mid=(lo+hi)*.5f;
                        if(Fits(mid)) lo=mid; else hi=mid;
                    }
                    next=lo;
                }
            }
            if ((next-current).sqrMagnitude<1e-12f) return;
            if(!drag.saved) { Checkpoint(); drag.saved=true; }
            var center=frame.Center(drag.index,next);
            if(circuits)
            {
                device.scaleX=Mathf.Clamp(next.x/.27f,.5f,2.5f);
                device.scaleZ=Mathf.Clamp(next.y/.15f,.5f,2.5f);
                if(drag.proportional) device.scaleY=Mathf.Clamp(drag.initialScale*(next.x/frame.size.x),.5f,2.5f);
                device.x=center.x; device.z=center.z;
                DrawCircuit(false);
            }
            else
            {
                if (drag.proportional) selected.scale=Mathf.Clamp(drag.initialScale*(next.x/frame.size.x),.25f,3f);
                else
                {
                    selected.length=next.x/selected.scale;
                    selected.width=next.y/selected.scale;
                }
                selected.x=center.x; selected.z=center.z;
                if(selected.free) selected.lift=Mathf.Clamp(center.y,0,Experiment.MaxLift);
                Changed(selected,!drag.proportional);
            }
        }
    }

    public sealed partial class LabHud
    {
        // Screen-space controls remain legible as the camera moves. Keep this
        // layer under the panels, and let the normal pointer path own all hits.
        readonly RectTransform[] corners=new RectTransform[4];
        readonly Vector2[] projectedCorners=new Vector2[4];
        readonly Image[] centers=new Image[4];
        RectTransform cornerLayer, sizeTag;
        Text sizeLabel;

        void CornerMode(float x,float y)
        {
            bool keep=lab.proportionalCorners;
            Button(x,y,145,36,"Keep proportions",keep?"Check":"Link2",()=>{
                lab.proportionalCorners=!keep;
                lab.dirty=true;
            },keep?Blue:Bg,keep?White:Ink,13);
        }

        void CreateCorners()
        {
            layer=cornerLayer=Node("Resize handles",0,0,0,0,root);
            for (int i=0;i<4;i++)
            {
                corners[i]=Node("Corner",0,0,12,12);
                Area(-1,-1,14,14,White,3,false,corners[i]);
                Area(0,0,12,12,Blue,2,false,corners[i]);
                centers[i]=Area(2,2,8,8,White,1,false,corners[i]);
            }
            sizeTag=Area(0,0,168,30,Ink,5).rectTransform;
            layer=sizeTag;
            sizeLabel=Label("",0,0,168,30,14,White,true,TextAnchor.MiddleCenter);
            layer=null;
        }

        void PositionCorners()
        {
            bool show=!Modal && lab.CanResize;
            if(show)
            {
                var frame=lab.Outline;
                for(int i=0;i<4;i++)
                {
                    var point=lab.ar.View.WorldToScreenPoint(lab.bench.table.TransformPoint(frame.Corner(i)));
                    if(point.z<=0) { show=false; break; }
                    projectedCorners[i]=point;
                }
            }
            if (cornerLayer.gameObject.activeSelf!=show) cornerLayer.gameObject.SetActive(show);
            if (!show) return;
            int active=lab.DraggedCorner;
            if(sizeTag.gameObject.activeSelf!=(active>=0)) sizeTag.gameObject.SetActive(active>=0);
            // Spread tiny projected corners by a few pixels so a centre tap
            // can still move the object. Hit tests use these same positions.
            Vector2 middle=(projectedCorners[0]+projectedCorners[1]+projectedCorners[2]+projectedCorners[3])*.25f;
            for(int i=0;i<4;i++)
            {
                var arm=projectedCorners[i]-middle;
                if(arm.sqrMagnitude<22*22*scale*scale)
                    projectedCorners[i]=middle+arm.normalized*(22*scale);
                var pt=projectedCorners[i];
                var local=new Vector2((pt.x-safe.x)/scale,(pt.y-safe.yMax)/scale);
                corners[i].anchoredPosition=local+new Vector2(-6,6);
                centers[i].color=i==active?Blue:White;
                if(i!=active) continue;
                var size=lab.Outline.size;
                sizeLabel.text=!lab.circuits && lab.selected.RoundBase ?
                    "Diameter "+(size.x*100).ToString("0.##")+" cm" :
                    (size.x*100).ToString("0.##")+" × "+(size.y*100).ToString("0.##")+" cm";
                sizeTag.anchoredPosition=new Vector2(Mathf.Clamp(local.x-84,8,w-176),Mathf.Clamp(local.y+54,42-h,-8));
            }
        }

        static float ArmDistance(Vector2 point,Vector2 a,Vector2 b)
        {
            var along=b-a;
            float t=Vector2.Dot(point-a,along)/Mathf.Max(along.sqrMagnitude,.0001f);
            return (point-a-along*Mathf.Clamp01(t)).sqrMagnitude;
        }

        internal bool ResizeCorner(Vector2 pixel,bool touch,out int index)
        {
            index=-1;
            if(!cornerLayer.gameObject.activeInHierarchy) return false;
            var frame=lab.Outline;
            Vector2 ScreenPoint(Vector3 local) => lab.ar.View.WorldToScreenPoint(lab.bench.table.TransformPoint(local));
            Vector2 body=ScreenPoint(frame.origin+frame.normal*(lab.circuits?.035f*lab.device.scaleY:lab.selected.Height*lab.selected.scale*.5f));
            float radius=(touch?20:11)*scale;
            float best=Mathf.Min(radius*radius,(pixel-body).sqrMagnitude*.72f);
            for(int i=0;i<4;i++)
            {
                var tip=frame.Corner(i);
                Vector2 point=ScreenPoint(tip);
                Vector2 a=ScreenPoint(tip-frame.u*(frame.arms.x*Footprint.X(i)));
                Vector2 b=ScreenPoint(tip-frame.v*(frame.arms.y*Footprint.Z(i)));
                float distance=Mathf.Min((projectedCorners[i]-pixel).sqrMagnitude,
                    Mathf.Min(ArmDistance(pixel,point,a),ArmDistance(pixel,point,b)));
                if(distance>best) continue;
                best=distance;
                index=i;
            }
            return index>=0;
        }
    }
}
