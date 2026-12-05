<template>
  <canvas ref="canvas" aria-hidden="true"></canvas>
</template>

<script setup lang="ts">
import { onMounted, onUnmounted, ref } from "vue";

const canvas = ref<HTMLCanvasElement>();
let frame = 0;
let observer: IntersectionObserver | undefined;

onMounted(() => {
  const el = canvas.value;
  const context = el?.getContext("2d");
  if (!el || !context || window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

  const sparks = Array.from({ length: 70 }, () => ({ x: Math.random(), y: Math.random(), size: 0.8 + Math.random() * 2.4, speed: 0.0008 + Math.random() * 0.0022 }));

  const draw = (time: number) => {
    if (el.width !== el.clientWidth || el.height !== el.clientHeight) {
      el.width = el.clientWidth;
      el.height = el.clientHeight;
    }
    context.clearRect(0, 0, el.width, el.height);
    for (const spark of sparks) {
      spark.y -= spark.speed;
      if (spark.y < 0) Object.assign(spark, { y: 1, x: Math.random() });
      context.fillStyle = `rgba(255, ${140 + spark.size * 30}, 40, ${spark.y})`;
      context.beginPath();
      context.arc(spark.x * el.width + Math.sin(time / 900 + spark.size * 9) * 12, spark.y * el.height, spark.size, 0, Math.PI * 2);
      context.fill();
    }
    frame = requestAnimationFrame(draw);
  };

  // só anima enquanto o topo está na tela
  observer = new IntersectionObserver(([entry]) => {
    cancelAnimationFrame(frame);
    if (entry?.isIntersecting) frame = requestAnimationFrame(draw);
  });
  observer.observe(el);
});

onUnmounted(() => {
  cancelAnimationFrame(frame);
  observer?.disconnect();
});
</script>

<style scoped>
canvas {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  pointer-events: none;
}
</style>
