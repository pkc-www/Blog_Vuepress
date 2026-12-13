import { defineComponent, h } from "vue";
import LabFocus from "./LabFocus.vue";

// 保留 Markdown 中的原组件名和属性（两个整流实验的初值不同）。
export function withLabFocus(component, name) {
  return defineComponent({
    name: name + "WithFocus",
    inheritAttrs: false,
    setup(_, { attrs, slots }) {
      return () => h(LabFocus, { name }, () => h(component, { ...attrs }, slots));
    },
  });
}
