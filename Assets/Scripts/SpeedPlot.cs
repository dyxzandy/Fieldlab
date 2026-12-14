using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    public sealed class SpeedPlot : MaskableGraphic
    {
        Bench bench;
        Part tracked;
        float previous;
        public void Bind(Bench b, Part p) { bench=b; tracked=p; SetVerticesDirty(); }
        void Update()
        {
            if (bench!=null && previous!=bench.time) { previous=bench.time; SetVerticesDirty(); }
        }
        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            if (bench==null) return;
            var r=rectTransform.rect;
            var grid=new Color32(220,229,238,255);
            var blue=new Color32(35,93,235,255);
            for(int i=0;i<=4;i++)
            {
                float y=r.yMin+r.height*i/4;
                Segment(vh,new Vector2(0,y),new Vector2(r.width,y),grid,.6f);
            }
            var list=bench.Readings(tracked);
            if(list==null || list.Count<2) return;
            float max=Mathf.Max(.1f,bench.Peak(tracked)*1.08f), duration=Mathf.Max(1,bench.time);
            Vector2 Point(Bench.Sample s) => new Vector2(r.width*s.time/duration,r.yMin+s.speed*r.height/max);
            int step=Mathf.Max(1,list.Count/350);
            for(int i=0;i<list.Count-1;i+=step)
                Segment(vh,Point(list[i]),Point(list[Mathf.Min(i+step,list.Count-1)]),blue,1.3f);
        }
        static void Segment(VertexHelper vh,Vector2 a,Vector2 b,Color32 tint,float halfWidth)
        {
            int i=vh.currentVertCount;
            Vector2 n=Vector2.Perpendicular((b-a).normalized)*halfWidth;
            vh.AddVert(a-n,tint,Vector2.zero); vh.AddVert(a+n,tint,Vector2.zero);
            vh.AddVert(b+n,tint,Vector2.zero); vh.AddVert(b-n,tint,Vector2.zero);
            vh.AddTriangle(i,i+1,i+2); vh.AddTriangle(i,i+2,i+3);
        }
    }
}
