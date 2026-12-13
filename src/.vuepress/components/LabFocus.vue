<script setup lang="ts">
import { ref } from "vue";

defineProps<{ name: string }>();
const dialog = ref<HTMLDialogElement>();
const toggle = ref<HTMLButtonElement>();
const expanded = ref(false);

// 非模态时原地排版。进入顶层时保留位置、组件实例和批注索引中的所有文本。
function expand() {
  const el = dialog.value!;
  el.parentElement!.style.height = el.parentElement!.getBoundingClientRect().height + "px";
  el.close();
  el.showModal();
  expanded.value = true;
}

function collapse() {
  const el = dialog.value!;
  el.close();
  el.open = true;
  el.parentElement!.style.removeProperty("height");
  expanded.value = false;
  toggle.value?.focus({ preventScroll: true });
}
</script>

<template>
  <div :id="name" class="rd-lab">
    <dialog
      ref="dialog"
      class="rd-lab-dialog"
      open
      :role="expanded ? 'dialog' : 'region'"
      aria-label="交互实验"
      @cancel.prevent="collapse"
      @keydown.esc="expanded && $event.stopPropagation()"
    >
      <div class="rd-lab-tools">
        <button
          ref="toggle"
          class="rd-lab-focus"
          type="button"
          :title="expanded ? '退出专注（Esc）' : '专注展开'"
          :aria-label="expanded ? '退出专注' : '专注展开'"
          :aria-expanded="expanded"
          @click="expanded ? collapse() : expand()"
        >
          <svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round">
            <path :d="expanded ? 'M4 9h5V4m11 5h-5V4M4 15h5v5m11-5h-5v5' : 'M4 9V4h5m6 0h5v5M4 15v5h5m6 0h5v-5'" />
          </svg>
        </button>
      </div>
      <slot />
    </dialog>
  </div>
</template>
