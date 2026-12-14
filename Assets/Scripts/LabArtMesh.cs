using UnityEngine;

namespace Fieldlab
{
    // Generated meshes have a native allocation independent of their MeshFilter.
    [DisallowMultipleComponent]
    public sealed class LabArtMesh : MonoBehaviour
    {
        [System.NonSerialized] public Mesh generated;
        void OnDestroy() { if (generated != null) Destroy(generated); }
    }
}
