import { onBeforeUnmount, ref, type Ref } from "vue";

// 书架和弹窗是两个独立的堆叠上下文。过渡层放在原生 dialog 内，
// 以视口坐标移动，不受书架裁切、横向位移或面板滚动的影响。
export function useSheetPreview(stage: Ref<HTMLElement | undefined>) {
  const inspectDialog = ref<HTMLDialogElement>();
  const inspecting = ref(false);
  let trigger: HTMLElement | null = null;
  let flight: HTMLElement | undefined;
  let animations: Animation[] = [];
  let closing = false;

  function sourceCover() {
    const covers = stage.value?.querySelectorAll<HTMLElement>(
      ".sp-slot-2d.is-selected .cs-sheet, .sp-open-trigger .cs-sheet",
    );
    return Array.from(covers ?? []).find(el => el.offsetWidth)?.getBoundingClientRect();
  }

  function clearFlight() {
    for (const animation of animations) {
      animation.onfinish = null;
      animation.cancel();
    }
    animations = [];
    flight?.remove();
    flight = undefined;
  }

  function unlockScroll() {
    document.documentElement.classList.remove("lb-lock");
    document.documentElement.style.removeProperty("--lb-sb-w");
  }

  function dismissPreview() {
    const dialog = inspectDialog.value;
    clearFlight();
    dialog?.classList.remove("is-ready", "is-closing", "has-flight");
    if (dialog?.open) dialog.close();
    unlockScroll();
    inspecting.value = closing = false;
    trigger?.focus({ preventScroll: true });
    trigger = null;
    window.removeEventListener("resize", finishTransition);
  }

  // 改变窗口大小时，旧的坐标已失效，直接落到目标布局。
  function finishTransition() {
    if (closing) return dismissPreview();
    clearFlight();
    inspectDialog.value?.classList.add("is-ready");
    inspectDialog.value?.classList.remove("has-flight");
  }

  function transition(dialog: HTMLDialogElement, source?: DOMRect) {
    const panel = dialog.querySelector<HTMLElement>(".sp-lb-shell");
    const sheet = panel?.querySelector<HTMLElement>(".cs-sheet");
    if (!panel || !sheet || !dialog.animate || window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      finishTransition();
      return;
    }

    const target = sheet.getBoundingClientRect();
    const frame = panel.getBoundingClientRect();
    const canFly = source && source.bottom > 0 && source.top < innerHeight &&
      target.top >= frame.top && target.bottom <= frame.bottom + 1;
    const duration = canFly ? (closing ? 380 : 540) : 210;
    dialog.style.setProperty("--lb-close-ms", `${canFly ? 380 : 210}ms`);
    const timing: KeyframeAnimationOptions = {
      duration, fill: "both", direction: closing ? "reverse" : "normal",
      easing: closing ? "cubic-bezier(.5, 0, .7, .55)" : "cubic-bezier(.24, .78, .22, 1)",
    };

    if (canFly) {
      // 使用相同的封面组件画面，只在飞行期间隐藏两端，避免出现双影。
      flight = sheet.cloneNode(true) as HTMLElement;
      flight.setAttribute("aria-hidden", "true");
      flight.classList.add("sp-flying");
      const image = flight.querySelector("img");
      if (image) image.loading = "eager";
      dialog.append(flight);
      dialog.classList.add("has-flight");
      const pose = (box: DOMRect) =>
        `translate3d(${box.x}px,${box.y}px,0) scale(${box.width / target.width},${box.height / target.height})`;
      animations.push(flight.animate([{ transform: pose(source) }, { transform: pose(target) }], timing));
    }

    // 面板从封面附近揭开，正文稍后显现。已滚出视口的封面只做淡入淡出。
    const left = Math.max(0, target.left - frame.left);
    const right = Math.max(0, frame.right - target.right);
    const inset = canFly ? `inset(10% ${right}px 10% ${left}px round 10px)` : "inset(0 round 12px)";
    animations.push(panel.animate([
      { opacity: 0, clipPath: inset },
      { opacity: 1, clipPath: "inset(0 round 12px)" },
    ], timing));
    const info = panel.querySelector(".sp-lb-info");
    if (info && canFly) {
      animations.push(info.animate([
        { opacity: 0, transform: "translateY(10px)" },
        { opacity: 0, transform: "translateY(10px)", offset: .42 },
        { opacity: 1, transform: "none" },
      ], { ...timing, easing: "ease-in-out" }));
    }
    animations[0].onfinish = finishTransition;
  }

  function openSheetLightbox(event: MouseEvent) {
    const dialog = inspectDialog.value;
    if (!dialog || dialog.open) return;
    trigger = event.currentTarget as HTMLElement;
    const source = sourceCover();
    const scrollbarWidth = Math.max(0, window.innerWidth - document.documentElement.clientWidth);
    document.documentElement.style.setProperty("--lb-sb-w", `${scrollbarWidth}px`);
    document.documentElement.classList.add("lb-lock");
    inspecting.value = true;
    dialog.showModal();
    const panel = dialog.querySelector(".sp-lb-shell");
    if (panel) panel.scrollTop = 0;
    window.addEventListener("resize", finishTransition);
    transition(dialog, source);
  }

  function closeSheetLightbox() {
    const dialog = inspectDialog.value;
    if (!dialog?.open || closing) return;
    closing = true;
    dialog.classList.add("is-closing");
    if (animations.length) {
      // 在展开过程中按 Esc，直接从当前帧沿原路径退回。
      for (const animation of animations) animation.reverse();
    } else {
      transition(dialog, sourceCover());
    }
  }

  onBeforeUnmount(dismissPreview);
  return { inspectDialog, inspecting, openSheetLightbox, closeSheetLightbox, dismissPreview };
}
