using System;
using UnityEngine;
using UnityEngine.EventSystems;
using UnityEngine.UI;

namespace Fieldlab
{
    // One mesh for the map, one for its linked horizontal scan. Local +Y is
    // up in Unity UI, matching the field calculation and the compass.
    public sealed class MagneticMap : MaskableGraphic, IPointerDownHandler, IDragHandler, IPointerUpHandler
    {
        internal MagneticField model;
        internal Action changed;
        internal bool vectors=true;
        internal float[] profile;
        internal float low,high;
        int? pointer;
        MagneticField.Source moving;
        Vector2 grab;
        static readonly Color32 Ink=new Color32(26,47,67,255), Blue=new Color32(35,93,235,255),
            North=new Color32(207,58,64,255), South=new Color32(41,100,172,255),
            Grid=new Color32(221,231,239,255), Axis=new Color32(166,185,202,255),
            Teal=new Color32(0,120,114,255), White=new Color32(255,255,255,255);
        internal float Scale => rectTransform.rect.width/(2*(profile==null?MagneticField.HalfWidth:model.ScanRange));

        Vector2 Point(PointerEventData e)
        {
            RectTransformUtility.ScreenPointToLocalPointInRectangle(rectTransform,e.position,e.pressEventCamera,out var p);
            return (p-rectTransform.rect.center)/Scale;
        }
        public void OnPointerDown(PointerEventData e)
        {
            if(pointer.HasValue || e.button!=PointerEventData.InputButton.Left) return;
            pointer=e.pointerId;
            grab=Vector2.zero;
            moving=null;
            if(profile!=null) { OnDrag(e); return; }

            var p=Point(e);
            if((p-model.probe).magnitude*Scale<25) grab=p-model.probe;
            else
            {
                int count=model.sources.Count;
                // Prefer the active source where two magnetic fields overlap.
                for(int i=0;i<count;i++)
                {
                    int index=(model.selected+count-i)%count;
                    var s=model.sources[index];
                    var delta=p-s.center;
                    var u=s.Axis;
                    if(s.wire ? delta.magnitude*Scale>26 :
                        Mathf.Abs(Vector2.Dot(delta,u))>s.length*.5f+5/Scale ||
                        Mathf.Abs(Vector2.Dot(delta,Vector2.Perpendicular(u)))>MagneticField.BarWidth*.5f+7/Scale) continue;
                    model.selected=index;
                    moving=s;
                    grab=delta;
                    break;
                }
            }
            OnDrag(e);
        }
        public void OnDrag(PointerEventData e)
        {
            if(e.pointerId!=pointer) return;
            var p=Point(e)-grab;
            if(moving!=null) moving.Move(p);
            else if(profile!=null) model.probe=model.ScanAt(p.x);
            else model.probe=new Vector2(Mathf.Clamp(p.x,-MagneticField.HalfWidth,MagneticField.HalfWidth),
                Mathf.Clamp(p.y,-MagneticField.HalfHeight,MagneticField.HalfHeight));
            changed();
        }
        public void OnPointerUp(PointerEventData e)
        {
            if(e.pointerId!=pointer) return;
            pointer=null;
            moving=null;
        }

        static void Triangle(VertexHelper mesh,Vector2 a,Vector2 b,Vector2 c,Color32 color)
        {
            int start=mesh.currentVertCount;
            mesh.AddVert(a,color,Vector2.zero);
            mesh.AddVert(b,color,Vector2.zero);
            mesh.AddVert(c,color,Vector2.zero);
            mesh.AddTriangle(start,start+1,start+2);
        }

        static void Segment(VertexHelper mesh,Vector2 a,Vector2 b,Color32 color,float thickness)
        {
            var n=Vector2.Perpendicular((b-a).normalized)*(thickness*.5f);
            Triangle(mesh,a+n,b+n,b-n,color);
            Triangle(mesh,a+n,b-n,a-n,color);
        }

        static void Disk(VertexHelper mesh,Vector2 c,float r,Color32 color)
        {
            var previous=c+r*Vector2.right;
            for(int i=1;i<=36;++i)
            {
                float theta=i*2*Mathf.PI/36;
                var next=c+r*new Vector2(Mathf.Cos(theta),Mathf.Sin(theta));
                Triangle(mesh,c,previous,next,color);
                previous=next;
            }
        }

        protected override void OnPopulateMesh(VertexHelper mesh)
        {
            mesh.Clear();
            if(model==null) return;
            if(profile!=null) { Plot(mesh); return; }
            var center=rectTransform.rect.center;
            float scale=Scale;
            Vector2 PointAt(float x,float y) => center+new Vector2(x,y)*scale;
            for(int i=-6;i<=6;i++)
                Segment(mesh,PointAt(i*.1f,-.3f),PointAt(i*.1f,.3f),i==0?Axis:Grid,1);
            for(int j=-3;j<=3;j++)
                Segment(mesh,PointAt(-.6f,j*.1f),PointAt(.6f,j*.1f),j==0?Axis:Grid,1);

            // A bounded scale makes weaker regions legible. Quantitative
            // readings and the profile always use the unscaled field.
            if(vectors)
            for(int i=-12;i<12;i++)
            for(int j=-6;j<6;j++)
            {
                var p=new Vector2((i+.5f)*.05f,(j+.5f)*.05f);
                var b=model.At(p);
                float magnitude=b.magnitude;
                if(magnitude<.00001f) continue;
                var u=b/magnitude;
                float weight=magnitude/(magnitude+3);
                float length=(.009f+.01f*weight)*scale;
                var c=center+p*scale;
                var head=c+u*length;
                var basePoint=head-u*(length*.66f);
                var side=Vector2.Perpendicular(u)*(length*.34f);
                Color32 tint=Color.Lerp(new Color32(122,160,169,255),Teal,weight);
                Segment(mesh,c-u*length,basePoint,tint,1.6f);
                Triangle(mesh,basePoint+side,head,basePoint-side,tint);
            }
            int dashes=model.vertical?15:30;
            for(int i=-dashes;i<dashes;i++)
                Segment(mesh,center+scale*model.ScanAt(.02f*i),center+scale*model.ScanAt(.02f*i+.01f),Blue,1.35f);
            for(int i=0;i<model.sources.Count;i++)
                if(i!=model.selected) Source(mesh,model.sources[i],false);
            if(model.sources.Count>0) Source(mesh,model.sources[model.selected],true);

            var at=center+model.probe*scale;
            Disk(mesh,at,24,Ink);
            Disk(mesh,at,21,White);
            for(int i=0;i<4;i++)
            {
                float t=i*Mathf.PI*.5f;
                var dir=new Vector2(Mathf.Cos(t),Mathf.Sin(t));
                Segment(mesh,at+18*dir,at+21*dir,Axis,1.4f);
            }
            var needle=model.At(model.probe).normalized;
            var sideNeedle=Vector2.Perpendicular(needle)*5.5f;
            if(needle.sqrMagnitude>0)
            {
                Triangle(mesh,at+sideNeedle,at+needle*18,at-sideNeedle,North);
                Triangle(mesh,at-sideNeedle,at-needle*18,at+sideNeedle,Ink);
            }
            Disk(mesh,at,2.8f,White);
            Disk(mesh,at,1.7f,Ink);
        }

        void Source(VertexHelper mesh,MagneticField.Source source,bool active)
        {
            float scale=Scale;
            var at=rectTransform.rect.center+source.center*scale;
            if(source.wire)
            {
                if(active) { Disk(mesh,at,22,Blue); Disk(mesh,at,19,White); }
                Disk(mesh,at,16,Ink);
                if(source.current>0) Disk(mesh,at,5,White);
                else if(source.current<0)
                {
                    Segment(mesh,at-new Vector2(6,6),at+new Vector2(6,6),White,3);
                    Segment(mesh,at-new Vector2(-6,6),at+new Vector2(-6,6),White,3);
                }
                return;
            }
            var u=source.Axis;
            var half=u*(scale*source.length*.5f);
            float width=scale*MagneticField.BarWidth;
            if(active)
            {
                Segment(mesh,at-half-5*u,at+half+5*u,Blue,width+10);
                Segment(mesh,at-half-2*u,at+half+2*u,White,width+4);
            }
            Segment(mesh,at-half,at,South,width);
            Segment(mesh,at,at+half,North,width);
        }

        void Plot(VertexHelper mesh)
        {
            Rect r=rectTransform.rect;
            float Y(float value) => Mathf.Lerp(r.yMin,r.yMax,(value-low)/(high-low));
            Vector2 At(int i) => new Vector2(Mathf.Lerp(r.xMin,r.xMax,(float)i/MagneticField.Intervals),Y(profile[i]));
            for(int i=0;i<=4;i++)
            {
                float x=r.xMin+r.width*i/4;
                Segment(mesh,new Vector2(x,r.yMin),new Vector2(x,r.yMax),Grid,1);
            }
            Segment(mesh,new Vector2(r.xMin,Y(0)),new Vector2(r.xMax,Y(0)),Axis,1.2f);
            for(int i=1;i<profile.Length;i++) Segment(mesh,At(i-1),At(i),Teal,2.2f);
            float px=r.center.x+(model.vertical?model.probe.y:model.probe.x)*Scale;
            Segment(mesh,new Vector2(px,r.yMin),new Vector2(px,r.yMax),Blue,1.4f);
        }
    }
}
