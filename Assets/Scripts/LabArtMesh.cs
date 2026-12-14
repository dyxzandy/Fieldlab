using UnityEngine;

namespace Fieldlab
{
    // Generated meshes have a native allocation independent of their MeshFilter.
    [DisallowMultipleComponent]
    public sealed class LabArtMesh : MonoBehaviour
    {
        [System.NonSerialized] public Mesh generated;
        [System.NonSerialized] public Material generatedMaterial;
        void OnDestroy()
        {
            if (generated != null) Destroy(generated);
            if (generatedMaterial != null) Destroy(generatedMaterial);
        }
    }
}
