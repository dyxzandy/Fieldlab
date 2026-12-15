using System.Collections.Generic;
using UnityEngine;
using UnityEngine.UI;

namespace Fieldlab
{
    // A screen-space vector anchored to the actual center of mass. All
    // elements ignore raycasts so a visible arrow never steals a drag.
    public sealed class AppliedForceGraphic : MaskableGraphic
    {
        Vector2 tip;
        int endOn;

        internal void Project(Vector2 offset,int direction)
        {
            if(tip==offset && direction==endOn) return;
            tip=offset;
            endOn=direction;
            SetVerticesDirty();
        }

        protected override void OnPopulateMesh(VertexHelper mesh)
        {
            mesh.Clear();
            void Triangle(Vector2 a,Vector2 b,Vector2 c,Color tint)
            {
                int n=mesh.currentVertCount;
                mesh.AddVert(a,tint,Vector2.zero);
                mesh.AddVert(b,tint,Vector2.zero);
                mesh.AddVert(c,tint,Vector2.zero);
                mesh.AddTriangle(n,n+1,n+2);
            }
            void Line(Vector2 a,Vector2 b,float r,Color tint)
            {
                var normal=Vector2.Perpendicular((b-a).normalized)*r;
                Triangle(a-normal,a+normal,b-normal,tint);
                Triangle(b-normal,a+normal,b+normal,tint);
            }
            void Dot(float radius,Color tint)
            {
                var last=Vector2.right*radius;
                for(int j=1;j<=20;j++)
                {
                    float angle=j*Mathf.PI*.1f;
                    var next=radius*new Vector2(Mathf.Cos(angle),Mathf.Sin(angle));
                    Triangle(Vector2.zero,last,next,tint);
                    last=next;
                }
            }
            // End-on views use a dot for a vector pointing towards the
            // observer and a cross for a vector pointing away.
            if(endOn!=0)
            {
                Dot(13,Color.white); Dot(11,color); Dot(8,Color.white);
                if(endOn>0) Dot(4,color);
                else
                {
                    Line(new Vector2(-5,-5),new Vector2(5,5),1.5f,color);
                    Line(new Vector2(-5,5),new Vector2(5,-5),1.5f,color);
                }
                return;
            }
            var u=tip.normalized;
            var normal=Vector2.Perpendicular(u);
            void Arrow(float border,Color tint)
            {
                var head=tip-(13+border)*u;
                Line(Vector2.zero,head+2*u,2+border,tint);
                Dot(4+border,tint);
                var wing=(6+border*1.5f)*normal;
                Triangle(head-wing,head+wing,tip+border*2*u,tint);
            }
            Arrow(1.5f,Color.white);
            Arrow(0,color);
        }
    }

    public sealed partial class LabHud
    {
        bool showApplied=true;
        static readonly Color ForceInk=C(0x933900),ForceLine=C(0xc25207),ForceBg=C(0xfffaf4);

        void ForceOverlay()
        {
            if(!showApplied || Modal || lost) return;
            var occupied=new List<Rect>();
            bindings.Add(occupied.Clear);
            // Keep labels inside the visible canvas when a body approaches
            // the edge. Try both sides of the tip before overlapping a label.
            float left=(Left-safe.x)/scale,right=w-(Right-(Screen.width-safe.xMax))/scale;
            float top=ShowingGroup?-153:-81,bottom=76-h;
            Vector2 Place(Vector2 tip,Vector2 direction)
            {
                Vector2 best=default;
                float cost=float.PositiveInfinity;
                void Try(Vector2 offset)
                {
                    Vector2 target=tip+offset;
                    Vector2 center=new Vector2(Mathf.Clamp(target.x,left+43,right-43),Mathf.Clamp(target.y,bottom+14,top-14));
                    var rect=new Rect(center.x-43,center.y-14,86,28);
                    float score=Vector2.Distance(target,center)+(rect.Contains(tip)?150:0);
                    foreach(var other in occupied) if(rect.Overlaps(other)) score+=100;
                    if(score<cost) { best=center;cost=score; }
                }
                if(Mathf.Abs(direction.x)>Mathf.Abs(direction.y))
                {
                    Try(Vector2.up*22); Try(Vector2.down*22);
                    Try(Vector2.right*(53*Mathf.Sign(direction.x)));
                }
                else
                {
                    Try(Vector2.up*(direction==Vector2.zero ? 31 : 22*Mathf.Sign(direction.y)));
                    Try(Vector2.right*58); Try(Vector2.left*58);
                }
                occupied.Add(new Rect(best.x-43,best.y-14,86,28));
                return best+new Vector2(-41.5f,12.5f);
            }
            foreach(var body in lab.experiment.parts)
            {
                if(!body.Moving || body.mount!=0 || body.locked) continue;
                // The selected item may acquire a force during a slider drag.
                if(body!=lab.selected && body.force==0 && body.sideForce==0 && body.upForce==0) continue;
                var anchor=Node("Applied force",0,0,1,1);
                var arrow=anchor.gameObject.AddComponent<AppliedForceGraphic>();
                arrow.raycastTarget=false;
                arrow.color=ForceLine;
                var plate=Area(0,0,83,25,ForceBg,6,false,anchor).rectTransform;
                var text=Label("",0,0,83,25,13,ForceInk,true,TextAnchor.MiddleCenter);
                text.rectTransform.SetParent(plate,false);
                float previous=-1;
                bindings.Add(()=>{
                    var view=lab.ar.View;
                    if(!lab.bench.ForceAt(body,out var center,out var force))
                    {
                        if(anchor.gameObject.activeSelf) anchor.gameObject.SetActive(false);
                        return;
                    }
                    var from=view.WorldToScreenPoint(center);
                    var origin=new Vector2(from.x-safe.x,from.y-safe.yMax)/scale;
                    bool visible=from.z>view.nearClipPlane && from.z<view.farClipPlane &&
                        origin.x>=left && origin.x<=right && origin.y>=bottom && origin.y<=top;
                    if(anchor.gameObject.activeSelf!=visible) anchor.gameObject.SetActive(visible);
                    if(!visible) return;
                    float magnitude=force.magnitude;
                    var direction=force/magnitude;
                    var ray=(center-view.transform.position).normalized;
                    float depth=Vector3.Dot(ray,direction);
                    // Use a small positive depth-scaled step. Even an object
                    // close to an AR camera cannot project behind the viewer.
                    var projected=view.WorldToScreenPoint(center+direction*(.05f*from.z));
                    var delta=(Vector2)(projected-from);
                    int endOn=Mathf.Abs(depth)>.99863f || delta.sqrMagnitude<.0001f ? (depth>0?-1:1) : 0;
                    var tip=Vector2.zero;
                    if(endOn==0)
                    {
                        var axis=delta.normalized;
                        float length=Mathf.Min(116,44+24*Mathf.Sqrt(magnitude*(1-depth*depth)));
                        // Separate near-parallel velocity and applied vectors.
                        if(body==lab.selected)
                        {
                            var velocity=lab.bench.Read(body).velocity;
                            if(velocity.sqrMagnitude>=.025f*.025f)
                            {
                                var v=lab.bench.table.TransformDirection(velocity.normalized);
                                var screen=(Vector2)(view.WorldToScreenPoint(center+v*(.05f*from.z))-from);
                                if(Vector2.Dot(screen.normalized,axis)>.92f)
                                    origin+=Vector2.Perpendicular(axis)*(axis.x<0?-14:14);
                            }
                        }
                        // Keep an outward arrowhead visible at panel edges.
                        float Room(float at,float delta,float min,float max) => Mathf.Abs(delta)<.0001f ?
                            float.PositiveInfinity : ((delta>0?max-8:min+8)-at)/delta;
                        float space=Mathf.Min(Room(origin.x,axis.x,left,right),Room(origin.y,axis.y,bottom,top));
                        if(space<28) origin-=axis*(28-space);
                        tip=axis*Mathf.Clamp(space,28,length);
                    }
                    anchor.anchoredPosition=origin;
                    arrow.Project(tip,endOn);
                    plate.anchoredPosition=Place(origin+tip,tip)-origin;
                    if(!Mathf.Approximately(previous,magnitude))
                    {
                        previous=magnitude;
                        text.text="F  "+TrialChannel.Format(magnitude)+" N";
                    }
                });
            }
        }
    }
}
