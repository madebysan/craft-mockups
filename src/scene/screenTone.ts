import type * as THREE from 'three'

/**
 * Every render (src/render/finish.ts) tone-maps the frame with Khronos Neutral,
 * which squeezes a white screen down to light grey. The screen's emitted light is
 * pre-boosted by the inverse of that curve, so a screenshot keeps its own pixel values.
 */
export const screenToneUniform = { value: 1 }

const INVERSE_NEUTRAL = /* glsl */ `
uniform float uScreenInverseNeutral;
uniform float uScreenEmitOnly;

// Inverse of three's / postprocessing's Neutral tone mapping (startCompression
// 0.76), ignoring its slight highlight desaturation
vec3 inverseNeutral(vec3 y) {
  const float startCompression = 0.76;
  const float d = 1.0 - startCompression;
  float peak = max(y.r, max(y.g, y.b));
  if (peak > startCompression) {
    // Capped: near 1 the inverse is so steep that blur mixing neighbours makes sparkles
    float out_ = min(peak, 0.97);
    float peakIn = d * d / (1.0 - out_) - d + startCompression;
    y *= peakIn / peak;
  }
  // Undo the toe: the forward curve maps the darkest channel x to 6.25x^2 below
  // 0.08 and to x - 0.04 above, shifting all three channels by the same amount
  float lowOut = min(y.r, min(y.g, y.b));
  float lowIn = lowOut < 0.04 ? 0.4 * sqrt(max(0.0, lowOut)) : lowOut + 0.04;
  return y + (lowIn - lowOut);
}
`

/**
 * Patches a screen material so screenToneUniform can switch the inverse curve on,
 * and so setScreenEmitOnly can drop all room lighting (full Screen glow).
 */
export function patchScreenTone(material: THREE.Material) {
  const emitOnly = { value: 0 }
  material.userData.emitOnly = emitOnly
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uScreenInverseNeutral = screenToneUniform
    shader.uniforms.uScreenEmitOnly = emitOnly
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `${INVERSE_NEUTRAL}\nvoid main() {`)
      .replace(
        '#include <emissivemap_fragment>',
        `#include <emissivemap_fragment>
        if (uScreenInverseNeutral > 0.5) totalEmissiveRadiance = inverseNeutral(totalEmissiveRadiance);`,
      )
      .replace(
        'vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;',
        `vec3 outgoingLight = totalDiffuse + totalSpecular + totalEmissiveRadiance;
        if (uScreenEmitOnly > 0.5) outgoingLight = totalEmissiveRadiance;`,
      )
  }
  material.customProgramCacheKey = () => 'craft-screen-tone'
}

/** At full glow the screen shows only its own pixels: no highlight or tint from the lights. */
export function setScreenEmitOnly(material: THREE.Material, on: boolean) {
  const uniform = material.userData.emitOnly as { value: number } | undefined
  if (uniform) uniform.value = on ? 1 : 0
}
