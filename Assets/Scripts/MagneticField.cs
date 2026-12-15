using System.Collections.Generic;
using System.Globalization;
using System.Text;
using UnityEngine;

namespace Fieldlab
{
    // Static XY section in metres. B is in microtesla throughout. Positive
    // current goes out of the page (+Z). The probe does not perturb the field.
    public sealed class MagneticField
    {
        public const float HalfWidth=.6f, HalfHeight=.3f, BarWidth=.052f, WireRadius=.012f;
        public const int Capacity=4, Intervals=240;
        public sealed class Source
        {
            public readonly bool wire;
            public Vector2 center;
            public float strength=6, length=.24f, current=5;
            public int degrees;
            public Source(bool wire,Vector2 center) { this.wire=wire; this.center=center; }
            public Vector2 Axis
            {
                get
                {
                    // A 180° flip must negate both components exactly. In
                    // particular, facing equal poles have a true null midway.
                    int angle=degrees%180;
                    float rad=angle*Mathf.Deg2Rad;
                    var north=angle==90?Vector2.up:new Vector2(Mathf.Cos(rad),Mathf.Sin(rad));
                    return degrees>=180 ? north*(-1) : north;
                }
            }
            public void Reverse()
            {
                if (wire) current=-current;
                else degrees=(degrees+180)%360;
            }

            // Opposite magnetic poles with finite smoothing radius. This
            // estimates the external field, not the material inside a bar.
            static Vector2 Pole(Vector2 r)
            {
                const float radius=BarWidth/3;
                float d2=r.sqrMagnitude+radius*radius;
                return r*(1/(d2*Mathf.Sqrt(d2)));
            }
            public Vector2 At(Vector2 point)
            {
                var r=point-center;
                if(wire)
                {
                    // Uniform current density inside a long round wire. At the
                    // surface the linear interior and 1/r exterior agree.
                    float scale=.2f*current/Mathf.Max(r.sqrMagnitude,WireRadius*WireRadius);
                    return new Vector2(-r.y*scale,r.x*scale);
                }
                var pole=Axis*(length*.5f-Mathf.Min(length*.1f,BarWidth*.25f));
                return (Pole(r-pole)-Pole(r+pole))*(.1f*strength);
            }

            public void Move(Vector2 next)
            {
                var a=Axis;
                float dx=wire?.032f:.5f*(Mathf.Abs(a.x)*length+Mathf.Abs(a.y)*BarWidth);
                float dy=wire?.032f:.5f*(Mathf.Abs(a.y)*length+Mathf.Abs(a.x)*BarWidth);
                center=new Vector2(Mathf.Clamp(next.x,dx-HalfWidth,HalfWidth-dx),
                                   Mathf.Clamp(next.y,dy-HalfHeight,HalfHeight-dy));
            }
        }

        public readonly List<Source> sources=new List<Source>();
        public Vector2 probe;
        public int selected;
        public int preset;
        public bool vertical;
        public MagneticField() { Reset(0); }

        public void Reset(int index)
        {
            preset=index;
            selected=0;
            sources.Clear();
            probe=new Vector2(.208f,.092f);
            if(index==1 || index==2)
            {
                sources.Add(new Source(false,new Vector2(-.18f,0)));
                sources.Add(new Source(false,new Vector2(.18f,0)){degrees=index==2?180:0});
                probe=Vector2.zero;
            }
            else if(index==0 || index==3)
            {
                sources.Add(new Source(index==3,Vector2.zero));
                if(index==3) probe=new Vector2(.16f,0);
            }
        }
        public void Add(bool wire)
        {
            if(sources.Count>=Capacity) return;
            // Choose the least crowded of four locations. Sources can also be
            // intentionally superposed to explore cancellation.
            Vector2 spot=default;
            float best=-1;
            for(int x=-1;x<=1;x+=2)
            for(int y=-1;y<=1;y+=2)
            {
                var here=new Vector2(x*.28f,y*.15f);
                float distance=(here-probe).sqrMagnitude;
                foreach(var other in sources)
                    distance=Mathf.Min(distance,(here-other.center).sqrMagnitude);
                if(distance>best) { spot=here; best=distance; }
            }
            selected=sources.Count;
            sources.Add(new Source(wire,spot));
        }

        public Vector2 At(Vector2 point)
        {
            Vector2 field=Vector2.zero;
            foreach(var source in sources) field+=source.At(point);
            return field;
        }

        public float ScanRange => vertical?HalfHeight:HalfWidth;
        public Vector2 ScanAt(float position)
        {
            float v=Mathf.Clamp(position,-ScanRange,ScanRange);
            return vertical ? new Vector2(probe.x,v) : new Vector2(v,probe.y);
        }
        public Vector2 SampleAt(int index) => ScanAt((index-Intervals/2)*(2*ScanRange/Intervals));
        public static float? Direction(Vector2 b) =>
            b.magnitude>.00001f ? Mathf.Atan2(b.y,b.x)*Mathf.Rad2Deg : (float?)null;
        public StringBuilder SweepCsv()
        {
            var csv=new StringBuilder("x_m,y_m,Bx_uT,By_uT,B_uT,direction_deg\n");
            for(int i=0;i<=Intervals;i++)
            {
                var p=SampleAt(i);
                var b=At(p);
                csv.AppendFormat(CultureInfo.InvariantCulture,"{0:R},{1:R},{2:R},{3:R},{4:R},{5:R}\n",
                    p.x,p.y,b.x,b.y,b.magnitude,Direction(b));
            }
            return csv;
        }
    }
}
