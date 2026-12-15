using System;
using System.IO;
using System.Text;
using System.Globalization;
using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    // One retained vector graphic for a diagram, in the overlay's top-left coordinates.
    // Labels and hit regions are ordinary HUD elements layered above the drawing.
    public sealed class DiagramsHud : MaskableGraphic
    {
        // Record the same vector primitives used on screen for a portable diagram.
        internal readonly StringBuilder vector=new StringBuilder();
        internal static string Number(float n) => n.ToString("0.##",CultureInfo.InvariantCulture);
        static string XY(Vector2 v) => Number(v.x)+" "+Number(v.y);
        internal static string Hex(Color c) => "#"+ColorUtility.ToHtmlStringRGB(c);
        readonly List<Vector2> vertices = new List<Vector2>();
        readonly List<Color32> colors = new List<Color32>();

        void Triangle(Vector2 a, Vector2 b, Vector2 c, Color tint)
        {
            vertices.Add(a); vertices.Add(b); vertices.Add(c);
            colors.Add(tint); colors.Add(tint); colors.Add(tint);
        }

        internal void Stroke(Vector2 a, Vector2 b, Color tint, float width=2)
        {
            vector.Append("<path fill='none' d='M"+XY(a)+"L"+XY(b)+"' stroke='"+Hex(tint)+"' stroke-width='"+Number(width)+"'/>");
            var n=Vector2.Perpendicular((b-a).normalized)*(.5f*width);
            var edge=Vector2.Perpendicular(n)*.45f;
            a+=edge; b-=edge;
            Triangle(a-n,b-n,b+n,tint); Triangle(a-n,b+n,a+n,tint);
        }

        internal void Dot(Vector2 at,float radius,Color tint)
        {
            vector.Append("<circle cx='"+Number(at.x)+"' cy='"+Number(at.y)+"' r='"+Number(radius)+"' fill='"+Hex(tint)+"'/>");
            int segments=radius>7 ? 32 : 16;
            Vector2 start=Vector2.right*radius;
            for(int i=1;i<=segments;++i)
            {
                float t=i*2*Mathf.PI/segments;
                var end=radius*new Vector2(Mathf.Cos(t),Mathf.Sin(t));
                Triangle(at,at+start,at+end,tint);
                start=end;
            }
        }

        internal void Arrow(Vector2 at,Vector2 tip,Color tint,float width=3)
        {
            var direction=(tip-at).normalized;
            var head=tip-direction*Mathf.Min((tip-at).magnitude*.48f,width*3.1f);
            var normal=Vector2.Perpendicular(direction)*width*1.55f;
            Stroke(at,head,tint,width);
            vector.Append("<path fill='"+Hex(tint)+"' d='M"+XY(head-normal)+"L"+XY(tip)+"L"+XY(head+normal)+"Z'/>");
            Triangle(head-normal,tip,head+normal,tint);
        }

        protected override void OnPopulateMesh(VertexHelper vh)
        {
            vh.Clear();
            for(int i=0;i<vertices.Count;i++)
            {
                Vector2 v=vertices[i];
                vh.AddVert(new Vector2(v.x,-v.y),colors[i],Vector2.zero);
                if(i%3==2) vh.AddTriangle(i-2,i-1,i);
            }
        }
    }

    public sealed partial class LabHud
    {
        int projection;
        static readonly Color DiagramPaper=C(0xf6f9fc);
        static readonly string[] Planes={"XY","ZY","XZ"};

        DiagramsHud sheet;
        Vector2 sheetAt;
        string diagramTitle,diagramNote;
        readonly StringBuilder diagramLabels=new StringBuilder();
        static string XmlText(string text)=>text.Replace("&","&amp;").Replace("<","&lt;").Replace(">","&gt;");
        void ExportDrawing()
        {
            string name="Fieldlab-"+(lab.circuits?"circuit":"free-body");
            string path=Path.Combine(Application.persistentDataPath,name+".svg");
#if UNITY_EDITOR
            path=UnityEditor.EditorUtility.SaveFilePanel("Export editable diagram",Application.persistentDataPath,name,"svg");
            if(string.IsNullOrEmpty(path))return;
#endif
            try
            {
                var svg=new StringBuilder("<svg xmlns='http://www.w3.org/2000/svg' width='1080' height='912' viewBox='0 0 768 648' font-family='Arial,sans-serif' stroke-linecap='round'>");
                svg.Append("<rect width='768' height='648' fill='white'/><text x='20' y='36' font-size='20' font-weight='bold' fill='#19354d'>Fieldlab   /   "+XmlText(diagramTitle)+"</text>");
                svg.Append("<g transform='translate(20 61)'><rect width='728' height='488' rx='10' fill='#f6f9fc'/>");
                svg.Append(sheet.vector.ToString()).Append(diagramLabels.ToString()).Append("</g>");
                svg.Append("<text x='20' y='582' font-size='14' fill='#19354d'>"+XmlText(diagramNote)+"</text>");
                string note=lab.circuits?"Wire crossings connect only at terminal dots.":"Estimates at release. Small vectors enlarged. Impacts and constraint reactions excluded.";
                svg.Append("<text x='20' y='614' font-size='13' fill='#51677f'>"+note+"</text>");
                svg.Append("<metadata id=\"fieldlab\">").Append(lab.DesignJson()).Append("</metadata></svg>");
                File.WriteAllText(path,svg.ToString(),new UTF8Encoding(false));
                Debug.Log("Saved diagram to "+path);
                lab.Notify("Saved "+Path.GetFileName(path));
            }
            catch(Exception ex) { Debug.LogWarning(ex.Message);lab.Notify("Could not export diagram."); }
        }

        void DiagramDialog()
        {
            float x=(w-1100)/2, y=(h-634)/2;
            Panel(x,y,1100,634);
            Icon(lab.circuits?"Component":"Axis3D",x+23,y+22,28,28,Blue);
            Label(lab.circuits?"Circuit diagram":"Free-body diagram",x+63,y+11,317,46,24,Ink,true);
            Button(x+1034,y+15,43,42,"","X",()=>Open(""),Bg,Sub);
            Vector2 origin=new Vector2(x+24,y+76);
            Area(origin.x,origin.y,728,488,DiagramPaper,13);
            var paper=Node("Vector diagram",origin.x,origin.y,728,488).gameObject.AddComponent<DiagramsHud>();
            paper.raycastTarget=false;
            sheet=paper;sheetAt=origin;
            diagramLabels.Clear();diagramTitle=diagramNote="";
            if(lab.circuits?lab.circuit.parts.Count>0:lab.Tracked!=null)
                Button(x+623,y+15,147,42,"Export SVG","FileDown",ExportDrawing,Pale,Blue,15);
            for(int i=20;i<724;i+=24)
                paper.Stroke(new Vector2(i,10),new Vector2(i,478),C(0xe5eef7),.85f);
            for(int i=4+24;i<487;i+=24)
                paper.Stroke(new Vector2(10,i),new Vector2(718,i),C(0xe5eef7),.85f);
            if(lab.circuits) CircuitSheet(paper,origin);
            else ForceSheet(paper,origin);
        }

        void DiagramText(string text, Vector2 center, float width, int size, Color color,bool vertical=false)
        {
            var point=center-sheetAt;
            string transform="translate("+DiagramsHud.Number(point.x)+" "+DiagramsHud.Number(point.y)+")"+(vertical?" rotate(-90)":"");
            diagramLabels.Append("<text transform='"+transform+"' text-anchor='middle' dy='.34em' font-size='"+size+"' font-weight='bold' fill='"+DiagramsHud.Hex(color)+"'>"+XmlText(text)+"</text>");
            var t=Label(text,0,0,width,size+4,size,color,true,TextAnchor.MiddleCenter);
            t.verticalOverflow=VerticalWrapMode.Truncate;
            t.resizeTextForBestFit=true; t.resizeTextMinSize=10; t.resizeTextMaxSize=size;
            t.rectTransform.pivot=Vector2.one*.5f;
            t.rectTransform.anchoredPosition=new Vector2(center.x,-center.y);
            if(vertical) t.rectTransform.localRotation=Quaternion.Euler(0,0,-90);
        }

        static Vector3 StartSpring(Experiment experiment,Part body,out bool constrained)
        {
            constrained=false;
            Vector3 total=Vector3.zero;
            foreach(var link in experiment.parts)
            {
                if(!link.Link || (body.id!=link.a && body.id!=link.b)) continue;
                if(link.kind!=Kind.Spring) { constrained=true; continue; }
                var other=experiment.Find(body.id==link.a ? link.b : link.a);
                if(other==null) continue;
                Vector3 separation=other.Center-body.Center;
                float extension=link.length>0 ? separation.magnitude-link.length : 0;
                Vector3 otherV=other.Moving ? MotionLaws.InitialVelocity(other) : Vector3.zero;
                float rate=Vector3.Dot(otherV-MotionLaws.InitialVelocity(body),separation.normalized);
                total+=separation.normalized*(link.stiffness*extension+link.damping*rate);
            }
            return total;
        }

        // A teaching model of t=0. The layout retains design poses during a run.
        // No contact impulses are read back from PhysX or presented as measurements.
        static string StartContact(Experiment e, Part p, Vector3 external,out Vector3 normal,out Vector3 friction)
        {
            normal=friction=Vector3.zero;
            var s=e.Find(p.support);
            var n=Vector3.up;
            var point=Vector3.zero;
            var shape=new Part.Shape(p);
            if(s!=null)
            {
                var up=s.Rotation*Vector3.up;
                bool incline=s.kind==Kind.Ramp;
                n=incline ? s.Rotation*(Quaternion.Euler(0,0,-s.angle)*Vector3.up) : up;
                point=incline?s.Center:s.Position+up*s.Height*s.scale;
            }
            float gap=Vector3.Dot(shape.center-point,n)-shape.Radius(n);
            Vector3 slip=MotionLaws.InitialVelocity(p);
            if(s!=null && s.kind==Kind.Conveyor) slip-=s.Rotation*Vector3.right*s.speed;
            if(Mathf.Abs(gap)>.0005f || Vector3.Dot(slip,n)>.0001f ||
               (e.rails && s==null && (Mathf.Abs(p.x)>.8f || Mathf.Abs(p.z)>.43f))) return "No initial contact";
            normal=n*Mathf.Max(0,-Vector3.Dot(external,n));
            float mu=(s==null ? e.friction : s.mu)*(p.kind==Kind.Cart?.12f:p.kind==Kind.Puck?.25f:1);
            float limit=normal.magnitude*mu;
            slip=Vector3.ProjectOnPlane(slip,n);
            friction=slip.sqrMagnitude>1e-8f ? -limit*slip.normalized :
                Vector3.ClampMagnitude(-Vector3.ProjectOnPlane(external,n),limit);
            return (s==null ? (e.rails?"Table":"Floor"):s.Title)+"   /   friction "+mu.ToString("0.###");
        }

        void ForceSheet(DiagramsHud paper,Vector2 o)
        {
            var e=lab.experiment;
            var bodies=e.parts.FindAll(q=>q.Moving && !q.locked && q.mount==0);
            var body=lab.Tracked;
            if(body==null || bodies.Count==0)
            {
                Label("Add an unpinned body to see its forces.",o.x+34,o.y+198,660,64,20,Sub,true,TextAnchor.MiddleCenter);
                Button(o.x+769,o.y+200,241,48,"Back to the table","Box",()=>Open(""),Blue,White);
                return;
            }
            int i0=Mathf.Max(0,bodies.IndexOf(body));
            var p=bodies[(i0+page)%bodies.Count];
            float x=o.x+752,y=o.y;
            Label("INITIAL FORCES    /    t = 0 s",o.x+325,y-58,270,36,14,Sub,true);
            for(int i=0;i<3;i++)
            {
                int plane=i;
                Button(o.x+773+i*73,y-59,65,39,Planes[i],"",()=>{projection=plane; lab.dirty=true;},
                    projection==i?Blue:Bg,projection==i?White:Sub);
            }
            Icon(p.kind.ToString(),x,y,68,48,White);
            Label(p.Title,x+77,y,172,26,18,Ink,true);
            Label((p.mass+p.payload).ToString("0.###")+" kg"+(p.payload>0?" with load":""),x+77,y+26,177,23,15,Sub);
            if(bodies.Count>1)
                Button(x+255,y+2,44,44,"","ChevronRight",()=>{page=(page+1)%bodies.Count; lab.dirty=true;},Bg,Blue);

            Vector3 weight=new Vector3(e.gravityX,-e.gravity,e.gravityZ)*(p.mass+p.payload)*p.gravityScale;
            Vector3 applied=p.Rotation*new Vector3(p.force,0,p.sideForce)+Vector3.up*p.upForce;
            Vector3 spring=StartSpring(e,p,out bool constrained);
            string contact=StartContact(e,p,weight+applied+spring,out Vector3 n,out Vector3 f);
            string[] names={"Weight","Applied","Springs","Normal","Friction"};
            var colors=new[]{Blue,C(0xc05708),C(0x7b44cb),Teal,C(0xbe387e)};
            var forces=new[]{weight,applied,spring,n,f};
            diagramTitle="Free-body diagram   /   "+p.Title+"   /   "+Planes[projection];
            for(int i=0;i<forces.Length;i++) diagramNote+=(i==0?"":"     ")+names[i]+" "+forces[i].magnitude.ToString("0.###",CultureInfo.InvariantCulture)+" N";
            Vector2 Project(Vector3 v)=>new Vector2(projection==1?v.z:v.x,projection==2?-v.z:-v.y);
            Vector2 center=new Vector2(364,244);
            float peak=.000001f;
            foreach(var v in forces) peak=Mathf.Max(peak,Project(v).magnitude);
            paper.Arrow(new Vector2(22,244),new Vector2(700,244),C(0x9bb0c7),1.8f);
            paper.Arrow(new Vector2(364,466),new Vector2(364,24),C(0x9bb0c7),1.8f);
            DiagramText("+"+Planes[projection][0],o+new Vector2(695,223),40,15,Sub);
            DiagramText("+"+Planes[projection][1],o+new Vector2(389,22),40,15,Sub);
            Label("FORCES",x,y+58,150,24,13,Sub,true);
            Label("Magnitude",x+145,y+58,154,24,13,Sub,true,TextAnchor.MiddleRight);
            var order=new List<int>();
            for(int i=0;i<forces.Length;i++)
            {
                float row=y+89+i*49;
                Area(x,row+6,9,9,colors[i],4.5f);
                Label(names[i],x+18,row-3,119,25,16,Ink,true);
                Label(forces[i].magnitude.ToString("0.###")+" N",x+141,row-3,158,25,16,colors[i],true,TextAnchor.MiddleRight);
                Vector2 v=Project(forces[i]);
                Label(Planes[projection]+"   ( "+v.x.ToString("0.###")+",  "+(-v.y).ToString("0.###")+" ) N",x+18,row+19,278,21,13,Sub);
                if(v.sqrMagnitude>1e-10f) order.Add(i);
            }
            // Draw shorter parallel vectors last. Separate coincident arrows sideways.
            order.Sort((a,b)=>Project(forces[b]).sqrMagnitude.CompareTo(Project(forces[a]).sqrMagnitude));
            var boxes=new List<Rect>();
            foreach(int i in order)
            {
                var v=Project(forces[i]);
                int matches=0;
                foreach(int j in order)
                {
                    if(i==j) break;
                    if(Vector2.Dot(v.normalized,Project(forces[j]).normalized)>.992f) ++matches;
                }
                var basePoint=center+Vector2.Perpendicular(v.normalized)*((matches+1)/2*11*(matches%2==0?-1:1));
                var tip=basePoint+v.normalized*Mathf.Max(22,173*v.magnitude/peak);
                if(matches>0) paper.Stroke(center,basePoint,colors[i],2);
                paper.Arrow(basePoint,tip,colors[i],4);
                // Offset the whole label beyond the tip, including for a tiny
                // horizontal force, then move crowded tags along the tangent.
                var direction=v.normalized;
                float margin=43*Mathf.Abs(direction.x)+12*Mathf.Abs(direction.y)+8;
                var tag=tip+direction*margin;
                Rect r=default;
                for(int k=0;k<24;k++)
                {
                    var candidate=tag+Vector2.Perpendicular(direction)*((k+1)/2*28*(k%2==0?-1:1));
                    r=new Rect(Mathf.Clamp(candidate.x-43,6,636),Mathf.Clamp(candidate.y-12,6,458),86,24);
                    if(!boxes.Exists(b=>b.Overlaps(r))) break;
                }
                boxes.Add(r);
                Area(o.x+r.x,o.y+r.y,r.width,r.height,White,8);
                DiagramText(names[i],o+r.center,r.width,14,colors[i]);
            }
            paper.Dot(center,10,White); paper.Dot(center,7,Ink);
            if(order.Count==0) DiagramText("No forces in this projection",o+new Vector2(364,194),330,16,Sub);
            Area(x,y+345,299,1,Line);
            Label(contact,x,y+353,299,32,15,Teal,true);
            bool omitted=constrained || p.locks!=0;
            Label("Estimates use one support and sliding friction. Impacts, drag, rolling and constraint reactions are omitted."+
                (omitted?" This body has a constraint.":""),x,y+389,299,96,15,Sub);
            Label("Arrows show projected forces at release. Very short arrows are enlarged for visibility.",o.x,y+502,1049,38,16,Sub);
        }

        // Orthogonal lead routing on a diagram grid. Component bodies and captions
        // reserve space. Existing wires are expensive to cross, and turns have a
        // small cost. Equal terminal positions are the only electrical junctions.
        sealed class DiagramRouter
        {
            const int W=91,H=61;
            readonly int[] cost=new int[W*H];
            readonly int[] prev=new int[W*H];
            readonly int[] fence=new int[W*H];
            readonly int[] steps={1,-1,W,-W};
            readonly Dictionary<int,int> terminals=new Dictionary<int,int>();
            public static Vector2 Point(int k)=>new Vector2(4+8*(k%W),4+8*(k/W));
            readonly Dictionary<int,int> centers=new Dictionary<int,int>();
            bool compact;
            public int Index(Device d)=>centers[d.id];
            public int Heading(Device d)
            {
                int turn=((d.yaw+45)/90)%4;
                if(compact) return turn==1 || turn==2 ? -1 : 1;
                return turn==1 ? W : turn==2 ? -1 : turn==3 ? -W : 1;
            }
            public int Extent(Device d)=>Mathf.Abs(Heading(d))==1 ? 6 : 7;

            // Fit large or translated experiments on the printed page, while
            // preserving their spatial relationships when labels still fit.
            bool Map(Circuit circuit)
            {
                float minX=float.PositiveInfinity,minZ=minX,maxX=-minX,maxZ=-minX;
                foreach(var d in circuit.parts)
                {
                    minX=Mathf.Min(minX,d.x);maxX=Mathf.Max(maxX,d.x);
                    minZ=Mathf.Min(minZ,d.z);maxZ=Mathf.Max(maxZ,d.z);
                }
                float sx=Mathf.Min(54,72/Mathf.Max(.01f,maxX-minX));
                float sz=Mathf.Min(60,42/Mathf.Max(.01f,maxZ-minZ));
                var occupied=new List<Rect>();
                foreach(var d in circuit.parts)
                {
                    int x=45+Mathf.RoundToInt((d.x-(minX+maxX)*.5f)*sx);
                    int y=30-Mathf.RoundToInt((d.z-(minZ+maxZ)*.5f)*sz);
                    bool vertical=Extent(d)==7;
                    float dx=vertical?4:7,dy=vertical?8:4;
                    var box=new Rect(x-dx,y-dy,dx*2,dy*2);
                    if (box.xMin<1 || box.xMax>W-2 || box.yMin<1 || box.yMax>H-2 ||
                        occupied.Exists(r=>r.Overlaps(box))) return false;
                    occupied.Add(box);
                    centers[d.id]=x+y*W;
                }
                return true;
            }

            public DiagramRouter(Circuit circuit)
            {
                if(!Map(circuit))
                {
                    // At most forty devices. A six-column layout leaves
                    // routing channels between adjacent symbols, even for
                    // tightly clustered groups separated by many metres.
                    compact=true;
                    var order=new List<Device>(circuit.parts);
                    order.Sort((a,b)=>a.z==b.z ? a.x.CompareTo(b.x) : b.z.CompareTo(a.z));
                    int cols=Mathf.Min(6,Mathf.CeilToInt(Mathf.Sqrt(order.Count*1.3f)));
                    int rows=(order.Count+cols-1)/cols;
                    for(int i=0;i<order.Count;i++)
                    {
                        int x=Mathf.RoundToInt((i%cols+.5f)*90/cols);
                        int y=Mathf.RoundToInt((i/cols+.5f)*60/rows);
                        centers[order[i].id]=x+y*W;
                    }
                }
                foreach(var d in circuit.parts)
                {
                    int center=Index(d),axis=Heading(d),half=Extent(d);
                    terminals[2*d.id]=center-half*axis;
                    terminals[2*d.id+1]=center+half*axis;
                    int across=half==6 ? W : 1;
                    for(int i=-half+1;i<half;i++) for(int j=-3;j<=3;j++)
                        fence[center+i*axis+j*across]=10000;
                    fence[center-half*axis]=fence[center+half*axis]=10000;
                }
            }

            static int Estimate(int i,int end)=>Math.Abs(i%W-end%W)+Math.Abs(i/W-end/W);

            public List<Vector2> Route(Lead lead)
            {
                var bends=new List<Vector2>();
                if(!terminals.TryGetValue(lead.a,out int start) || !terminals.TryGetValue(lead.b,out int end))
                    return bends;
                for(int j=0;j<cost.Length;j++) cost[j]=int.MaxValue;
                cost[start]=0; prev[start]=start;
                var queue=new SortedSet<(int score,int cell)>();
                queue.Add((Estimate(start,end),start));
                while(queue.Count>0)
                {
                    var entry=queue.Min;
                    queue.Remove(entry);
                    int i=entry.cell;
                    if(i==end) break;
                    if(entry.score!=cost[i]+Estimate(i,end)) continue;
                    foreach(int delta in steps)
                    {
                        int j=i+delta;
                        if(j%W<1 || j%W>=W-1 || j<W || j>=W*(H-1)) continue;
                        int next=cost[i]+1+(i==start || i-prev[i]==delta ? 0 : 5)+(j==end ? 0 : fence[j]);
                        if(next>=cost[j]) continue;
                        cost[j]=next; prev[j]=i;
                        queue.Add((next+Estimate(j,end),j));
                    }
                }
                if(cost[end]==int.MaxValue) return bends;
                int step=0;
                for(int i=end;i!=start;i=prev[i])
                {
                    if(i-prev[i]!=step) bends.Add(Point(i));
                    step=i-prev[i];
                    if(i!=end && fence[i]<10000) fence[i]=17;
                }
                bends.Add(Point(start));
                return bends;
            }
        }

        string DeviceCaption(Device d)
        {
            if(d.tripped) return "Tripped";
            if(d.Adjustable) return d.ShortValue;
            if(d.Junction) return d.current>0?"On":"Off";
            if(d.kind==DeviceKind.Switch) return d.closed?"Closed":"Open";
            return d.floating?"Floating":Reading(d,d.kind==DeviceKind.Ammeter?1:0);
        }

        void CircuitSymbol(DiagramsHud g,Vector2 o,Device d,bool active,int index,DiagramRouter router)
        {
            var center=DiagramRouter.Point(router.Index(d));
            var axis=DiagramRouter.Point(router.Index(d)+router.Heading(d))-center;
            axis=axis.normalized;
            bool vertical=axis.y!=0;
            var across=Vector2.Perpendicular(axis);
            int reach=router.Extent(d)*8;
            Vector2 At(float u,float v=0)=>center+axis*u+across*v;
            Color ink=active?Blue:Ink;
            float rw=vertical?58:87,rh=vertical?101:58;
            // Clear hit area accepts taps on the symbol, its name and its value.
            var hit=Area(o.x+center.x-rw/2,o.y+center.y-rh/2,rw,rh,Color.clear,6,true);
            var pick=hit.gameObject.AddComponent<Button>();
            pick.navigation=new Navigation{mode=Navigation.Mode.None};
            pick.onClick.AddListener(()=>{page=index; lab.dirty=true;});

            int gap=d.Load && d.kind!=DeviceKind.Lamp ? 22 :
                d.kind==DeviceKind.Battery || d.kind==DeviceKind.Capacitor ? 5 :
                d.kind==DeviceKind.Switch || d.kind==DeviceKind.Inductor ? 16 : 13;
            g.Stroke(At(-reach),At(-gap),ink,2.4f);
            g.Stroke(At(gap),At(reach),ink,2.4f);
            switch(d.kind)
            {
                case DeviceKind.Battery:
                    g.Stroke(At(-5,-14),At(-5,14),ink,2.8f);
                    g.Stroke(At(5,-7),At(5,7),ink,4);
                    g.Stroke(At(-17,-9),At(-11,-9),RedPost,1.7f);
                    g.Stroke(At(-14,-12),At(-14,-6),RedPost,1.7f);
                    break;
                case DeviceKind.Capacitor:
                    g.Stroke(At(-5,-13),At(-5,13),ink,2.8f);
                    g.Stroke(At(5,-13),At(5,13),ink,2.8f);
                    break;
                case DeviceKind.Inductor:
                    for(int turn=0;turn<4;turn++)
                    {
                        var start=At(-16+turn*8);
                        for(int j=1;j<=10;j++)
                        {
                            float a=j*Mathf.PI/10;
                            var next=At(-12+turn*8-4*Mathf.Cos(a),-9*Mathf.Sin(a));
                            g.Stroke(start,next,ink,2.3f);
                            start=next;
                        }
                    }
                    break;
                case DeviceKind.Diode:
                case DeviceKind.LED:
                    g.Stroke(At(-13),At(-7),ink);
                    g.Stroke(At(-7,-9),At(-7,9),ink,2.3f);
                    g.Stroke(At(-7,-9),At(7),ink,2.3f);
                    g.Stroke(At(-7,9),At(7),ink,2.3f);
                    g.Stroke(At(7,-9),At(7,9),ink,2.3f);
                    g.Stroke(At(7),At(13),ink);
                    if(d.kind==DeviceKind.LED)
                    {
                        var light=d.current>0?RedPost:Sub;
                        g.Arrow(At(0,-8),At(7,-14),light,1.8f);
                        g.Arrow(At(9,-8),At(16,-14),light,1.8f);
                    }
                    break;
                case DeviceKind.Fuse:
                    g.Stroke(At(-13,-6),At(13,-6),ink);
                    g.Stroke(At(-13,6),At(13,6),ink);
                    g.Stroke(At(-13,-6),At(-13,6),ink);
                    g.Stroke(At(13,-6),At(13,6),ink);
                    g.Stroke(At(-13),At(d.tripped?-5:13),ink);
                    if(d.tripped) g.Stroke(At(5),At(13),ink);
                    break;
                case DeviceKind.Thermistor:
                case DeviceKind.LDR:
                case DeviceKind.Resistor:
                case DeviceKind.Rheostat:
                    Vector2 last=At(-22);
                    for(int j=0;j<7;j++)
                    {
                        Vector2 next=j==6?At(22):At(-18+7.2f*j,j%2==0?-7:7);
                        g.Stroke(last,next,ink,2.3f);
                        last=next;
                    }
                    if(d.kind==DeviceKind.Thermistor)
                    {
                        g.Stroke(At(-17,12),At(-11,12),Teal);
                        g.Stroke(At(-11,12),At(13,-12),Teal);
                    }
                    if(d.kind==DeviceKind.LDR)
                    {
                        g.Arrow(At(-15,-14),At(-8,-8),Teal,1.8f);
                        g.Arrow(At(-2,-14),At(5,-8),Teal,1.8f);
                    }
                    if(d.kind==DeviceKind.Rheostat) g.Arrow(At(-16,13),At(16,-13),Teal,2.4f);
                    break;
                case DeviceKind.Switch:
                    g.Dot(At(-16),3.6f,ink); g.Dot(At(16),3.6f,ink);
                    g.Stroke(At(-16),d.closed?At(16):At(12,-13),ink,2.8f);
                    break;
                default:
                    g.Dot(center,14.3f,ink);
                    g.Dot(center,11.9f,d.kind==DeviceKind.Lamp && d.power>.0001f?C(0xffe4a1):White);
                    if(d.kind==DeviceKind.Lamp)
                    {
                        g.Stroke(At(-9,-9),At(9,9),ink);
                        g.Stroke(At(-9,9),At(9,-9),ink);
                    }
                    else DiagramText(d.kind==DeviceKind.Ammeter?"A":"V",o+center,20,16,ink);
                    break;
            }
            g.Dot(At(-reach),6,White); g.Dot(At(-reach),4.5f,RedPost);
            g.Dot(At(reach),6,White); g.Dot(At(reach),4.5f,BlackPost);
            Vector2 down=vertical?Vector2.right:Vector2.up;
            DiagramText(d.Title,o+center-down*23,vertical?98:85,13,ink,vertical);
            DiagramText(DeviceCaption(d),o+center+down*23,vertical?98:85,13,active?Blue:Teal,vertical);
        }

        void CircuitSheet(DiagramsHud paper,Vector2 o)
        {
            var c=lab.circuit;
            float x=o.x+752,y=o.y;
            if(c.parts.Count==0)
            {
                Label("Add components to draw your circuit.",o.x+40,y+193,648,64,21,Sub,true,TextAnchor.MiddleCenter);
                Button(x+12,y+200,260,48,"Choose an experiment","BookOpen",()=>Open("Circuit experiments"),Blue,White);
                return;
            }
            int first=Mathf.Max(0,c.parts.IndexOf(lab.device));
            int index=(first+page)%c.parts.Count;
            var selected=c.parts[index];
            diagramTitle="Circuit diagram   /   "+c.status;
            diagramNote=selected.Title+"     "+Reading(selected,0)+"     "+Reading(selected,1)+"     "+Reading(selected,2);
            var router=new DiagramRouter(c);
            foreach(var wire in c.wires)
            {
                var bends=router.Route(wire);
                Color tint=wire.a/2==selected.id || wire.b/2==selected.id ? Blue : C(0x58708c);
                for(int j=1;j<bends.Count;j++) paper.Stroke(bends[j-1],bends[j],DiagramPaper,6.5f);
                for(int j=1;j<bends.Count;j++) paper.Stroke(bends[j-1],bends[j],tint,2.5f);
            }
            for(int i=0;i<c.parts.Count;i++)
                CircuitSymbol(paper,o,c.parts[i],i==index,(i-first+c.parts.Count)%c.parts.Count,router);

            Label(c.parts.Count+" components     /     "+c.wires.Count+" wires",o.x+305,y-58,350,36,15,Sub,true);
            Area(x,y-61,232,41,c.fault?Blush:Mint,10);
            Label(c.status,x+6,y-62,220,43,16,c.fault?Danger:Teal,true,TextAnchor.MiddleCenter);
            Icon(selected.kind.ToString(),x,y,66,46,White);
            Label(selected.Title,x+72,y,180,26,18,Ink,true);
            Label(DeviceCaption(selected),x+72,y+26,180,22,15,Teal,true);
            if(c.parts.Count>1)
                Button(x+255,y+2,44,44,"","ChevronRight",()=>{page=(page+1)%c.parts.Count;lab.dirty=true;},Bg,Blue);
            string[] quantities={"Voltage","Current","Power"};
            for(int i=0;i<3;i++)
            {
                float row=y+68+i*41;
                Label(quantities[i],x,row,118,36,16,Sub);
                Label(Reading(selected,i),x+108,row,191,36,18,Ink,true,TextAnchor.MiddleRight);
            }
            Label(c.fault ? FaultHint(c.status):selected.floating?"Terminals have no shared reference.":
                selected.kind==DeviceKind.Battery?"Positive current leaves the red terminal.":"Positive current enters the red terminal.",
                x,y+199,299,46,14,c.fault?Danger:Sub);
            Area(x,y+255,299,1,Line);
            Label("TERMINALS",x,y+266,299,30,13,Sub,true);
            for(int i=0;i<2;i++)
            {
                var key=selected.id*2+i;
                int count=c.wires.FindAll(wire=>wire.a==key || wire.b==key).Count;
                float row=y+299+36*i;
                Area(x,row+8,12,12,i==0?RedPost:BlackPost,6);
                Label(i==0?"+ Red":"− Black",x+20,row,115,28,16,Ink,true);
                Label(count+(count==1?" wire":" wires"),x+140,row,158,28,15,Sub,false,TextAnchor.MiddleRight);
            }
            if(selected.kind==DeviceKind.Switch)
                Button(x,y+379,299,46,selected.closed?"Open switch":"Close switch","",()=>{
                    lab.Checkpoint(); selected.closed=!selected.closed; lab.RefreshCircuit(); lab.dirty=true;
                },Teal,White,16);
            Button(x,y+440,299,46,"All readings","Gauge",()=>Open("Readings"),Pale,Blue);
            Label("Tap a symbol to inspect its readings. Blue wires connect to it. Wires join only at terminal dots.",o.x,y+502,1052,38,16,Sub);
        }
    }
}
