// QA harness: the shared UI components as plain host elements.
import { createElement as h, Fragment } from "react";

export const cx = (...a: unknown[]) => a.filter((x) => typeof x === "string").join(" ");
export const Button = ({ children, onClick, disabled, loading }: any) => h("button", { onClick, disabled: disabled || loading }, children);
export const IconButton = ({ label, onClick, disabled }: any) => h("button", { onClick, disabled }, label);
export const TooltipProvider = ({ children }: any) => h(Fragment, null, children);
export const Tooltip = ({ children }: any) => h(Fragment, null, children);
export const Kbd = ({ children }: any) => h("kbd", null, children);
export const Dialog = ({ open, title, description, children, footer }: any) => (open ? h("dialog", { title }, h("h2", null, title), description, children, h("footer", null, footer)) : null);
export const Menu = ({ trigger, children }: any) => h("menu", null, trigger, children);
export const MenuItem = ({ children, onSelect, disabled }: any) => h("item", { onClick: onSelect, disabled }, children);
export const MenuSeparator = () => null;
export const Switch = ({ checked, onChange, label, disabled }: any) => h("switch", { checked, onChange, label, disabled });
export const Slider = () => null;
export const TextInput = (p: any) => h("input", p);
export const Select = ({ children, ...p }: any) => h("select", p, children);
export const Segmented = ({ options, onChange, value }: any) => h("segmented", { value }, options.map((o: any) => h("button", { key: o.value, onClick: () => onChange(o.value) }, o.label)));
export const Field = ({ label, children }: any) => h("label", null, label, children);
export const Progress = () => null;
export const Spinner = () => null;
export const Badge = ({ children }: any) => h("span", null, children);
export const Callout = ({ children }: any) => h("p", null, children);
