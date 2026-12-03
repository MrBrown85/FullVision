// What s/row-owner.js sets for other files to use, as the type check sees it.
interface Window {
  RowOwner: any;
}
// Set on window by s/row-owner.js; read by name in files not type-checked yet.
declare var RowOwner: any;
