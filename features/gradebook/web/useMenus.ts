import { useQuestion } from '../../../ui/useQuestion.tsx';
import type { ViewProps } from './ScoresGrid.tsx';
import { useCellMenu } from './useCellMenu.ts';
import type { GridSheet } from './useChosen.ts';
import type { useGridKeys } from './useGridKeys.ts';
import { useNameMenu } from './useNameMenu.ts';
import { useTitleMenu } from './useTitleMenu.ts';

/** The menus on a view's scores, titles and names, the same in both. */
export function useMenus(sheet: GridSheet, keys: ReturnType<typeof useGridKeys>, props: ViewProps) {
  const { only, onObserve, offer, results } = props;
  const { box: question, ask } = useQuestion();
  return {
    question,
    cell: useCellMenu(sheet, keys, offer, onObserve),
    title: useTitleMenu(sheet, offer, ask, results, keys.typeDown),
    name: useNameMenu(sheet, keys, offer, only, onObserve),
  };
}
