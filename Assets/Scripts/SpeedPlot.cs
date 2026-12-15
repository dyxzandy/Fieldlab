using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    // Both the live preview and the graph inspector use these same measured
    // samples. Keep temporal order even when the horizontal value reverses.
    public sealed class SpeedPlot : MaskableGraphic
    {
        readonly List<Vector2> points=new List<Vector2>();
        List<Bench.Sample> samples;
        TrialChannel horizontal,vertical;
        float minX=float.PositiveInfinity,minY=float.PositiveInfinity;
        float maxX=float.NegativeInfinity,maxY=float.NegativeInfinity;
        int inspect=-1;
        internal TrialRange X,Y;
        internal int Index
        {
            set { if(inspect!=value) { inspect=value; SetVerticesDirty(); } }
        }

        internal void Bind(Bench bench,Part tracked,TrialChannel horizontal,TrialChannel vertical)
        {
            samples=bench.Readings(tracked);
            this.horizontal=horizontal;
            this.vertical=vertical;
            Refresh();
        }

        // Circuit response curves replace the entire series when a component
        // changes. Their duration may be shorter than a mechanics sample.
        internal void SetTrace(CircuitTrace trace,int channel)
        {
            points.Clear();
            float low=0,high=0;
            for(int i=0;i<=CircuitTrace.Steps;i++)
            {
                float y=(float)trace.Value(i,channel);
                low=Mathf.Min(low,y);
                high=Mathf.Max(high,y);
                points.Add(new Vector2((float)(trace.Duration*i/CircuitTrace.Steps),y));
            }
            X=new TrialRange{low=0,high=(float)trace.Duration};
            if(high==low) { low=-1; high=1; }
            float pad=.06f*(high-low);
            Y=new TrialRange{low=low-pad,high=high+pad};
            SetVerticesDirty();
        }

        // Append each sample once. Invalid samples form a gap in the line.
        internal void Refresh()
        {
            if(samples==null || (points.Count!=0 && points.Count==samples.Count)) return;
            for(int i=points.Count;i<samples.Count;i++)
            {
                var s=samples[i];
                float x=horizontal.Value(s), y=vertical.Value(s);
                points.Add(new Vector2(x,y));
                if(!TrialChannel.Valid(x) || !TrialChannel.Valid(y)) continue;
                minX=Mathf.Min(minX,x); maxX=Mathf.Max(maxX,x);
                minY=Mathf.Min(minY,y); maxY=Mathf.Max(maxY,y);
            }
            X=TrialRange.Fit(minX,maxX,horizontal.kind==TrialQuantity.Time);
            Y=TrialRange.Fit(minY,maxY,vertical.kind==TrialQuantity.Time);
            SetVerticesDirty();
        }

        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            var r=rectTransform.rect;
            var grid=new Color32(224,231,239,255);
            var zero=new Color32(156,174,197,255);
            var blue=new Color32(35,93,235,255);
            Vector2 Point(float x,float y)=>new Vector2(r.xMin+r.width*x,r.yMin+r.height*y);
            for(int i=0;i<=4;i++)
            {
                float s=i*.25f;
                Segment(vh,Point(0,s),Point(1,s),grid,.55f);
                Segment(vh,Point(s,0),Point(s,1),grid,.55f);
            }
            if(X.low<=0 && X.high>=0) Segment(vh,Point(X.Fraction(0),0),Point(X.Fraction(0),1),zero,.75f);
            if(Y.low<=0 && Y.high>=0) Segment(vh,Point(0,Y.Fraction(0)),Point(1,Y.Fraction(0)),zero,.75f);
            bool connected=false;
            Vector2 last=default,mark=default;
            bool show=false;
            for(int i=0;i<points.Count;i++)
            {
                var v=points[i];
                if(!TrialChannel.Valid(v.x) || !TrialChannel.Valid(v.y)) { connected=false; continue; }
                var current=Point(X.Fraction(v.x),Y.Fraction(v.y));
                if(connected) Segment(vh,last,current,blue,1.3f);
                if(i==(inspect<0?points.Count-1:inspect)) { mark=current; show=true; }
                last=current;
                connected=true;
            }
            if(show)
            {
                if(inspect>=0) Segment(vh,new Vector2(mark.x,r.yMin),mark,zero,.7f);
                Dot(vh,mark,inspect>=0?6:4,Color.white);
                Dot(vh,mark,inspect>=0?4.5f:3,blue);
            }
        }
        static void Segment(VertexHelper vh,Vector2 a,Vector2 b,Color32 tint,float halfWidth)
        {
            int i=vh.currentVertCount;
            Vector2 n=Vector2.Perpendicular((b-a).normalized)*halfWidth;
            vh.AddVert(a-n,tint,Vector2.zero); vh.AddVert(a+n,tint,Vector2.zero);
            vh.AddVert(b+n,tint,Vector2.zero); vh.AddVert(b-n,tint,Vector2.zero);
            vh.AddTriangle(i,i+1,i+2); vh.AddTriangle(i,i+2,i+3);
        }

        static void Dot(VertexHelper vh,Vector2 at,float radius,Color32 color)
        {
            int center=vh.currentVertCount;
            vh.AddVert(at,color,Vector2.zero);
            for(int i=0;i<16;i++)
            {
                float angle=i*Mathf.PI/8;
                vh.AddVert(at+radius*new Vector2(Mathf.Cos(angle),Mathf.Sin(angle)),color,Vector2.zero);
                if(i>0) vh.AddTriangle(center,center+i,center+i+1);
            }
            vh.AddTriangle(center,center+16,center+1);
        }
    }
}
