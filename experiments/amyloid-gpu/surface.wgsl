// Experimental equivalent of the pinned Sawaya sphere visibility loop.
// Integer point counts are read back; area arithmetic remains float64 on CPU.
@group(0) @binding(0) var<storage, read> atoms: array<vec4<f32>>;
@group(0) @binding(1) var<storage, read> points: array<vec4<f32>>;
@group(0) @binding(2) var<storage, read> offsets: array<u32>;
@group(0) @binding(3) var<storage, read> neighbors: array<vec2<u32>>;
@group(0) @binding(4) var<storage, read_write> counts: array<vec4<u32>>;
var<workgroup> partial: array<vec4<u32>, 64>;

@compute @workgroup_size(64)
fn main(@builtin(workgroup_id) group: vec3<u32>, @builtin(local_invocation_index) lane: u32) {
    let i = group.x;
    let atom = atoms[i];
    var accessible = vec4<u32>(0u);
    for (var k = lane; k < arrayLength(&points); k += 64u) {
        let position = atom.xyz + points[k].xyz * atom.w;
        var full = false;
        var chain = false;
        var local = false;
        for (var n = offsets[i]; n < offsets[i + 1u]; n++) {
            let neighbor = neighbors[n];
            let other = atoms[neighbor.x];
            let d = position - other.xyz;
            if (dot(d, d) >= other.w * other.w) { continue; }
            full = true;
            chain = chain || ((neighbor.y & 1u) != 0u);
            local = local || ((neighbor.y & 2u) != 0u);
            if (chain && local) { break; }
        }
        accessible += vec4<u32>(select(0u, 1u, !full), select(0u, 1u, !chain), select(0u, 1u, !local), 0u);
    }
    partial[lane] = accessible;
    workgroupBarrier();
    for (var stride = 32u; stride > 0u; stride /= 2u) {
        if (lane < stride) { partial[lane] += partial[lane + stride]; }
        workgroupBarrier();
    }
    if (lane == 0u) { counts[i] = partial[0]; }
}
