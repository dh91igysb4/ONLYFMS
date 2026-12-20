/** 어종 ID와 기본 이름은 유지하고 화면에서만 개체의 색을 구분한다. */
export function fishDisplayName(name: string, shiny = false): string {
  return shiny ? `색이 다른 ${name}` : name
}
