export type PreviewAxis = {
  id: "arrangement" | "variant" | "size" | "state";
  defaultId: string;
  options: { id: string; props: Record<string, string | boolean> }[];
};
