// What teacher/add-work-stage.js sets for other files to use, as the type check sees it.
declare var AddWorkStage: {
  stage(list: { id: string; had?: string }[]): any;
  run(s: any, api: any, opts?: any): Promise<any>;
};
interface Window {
  AddWorkStage?: typeof AddWorkStage;
}
