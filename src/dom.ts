/** Typed getElementById for markup that always exists in index.html. */
export function el<T extends HTMLElement = HTMLElement>(id: string): T {
  return document.getElementById(id) as T;
}
