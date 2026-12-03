// Wrap an AgTable in this class to show its rows as stacked cards below sm (header hidden, cells wrap, row actions stay
// on screen). From sm up the table is unchanged.
export const stackOnMobile = [
  "max-sm:[&_thead]:hidden max-sm:[&_table]:block max-sm:[&_tbody]:block",
  "max-sm:[&_tr]:flex max-sm:[&_tr]:flex-wrap max-sm:[&_tr]:items-center max-sm:[&_tr]:gap-x-3 max-sm:[&_tr]:gap-y-2 max-sm:[&_tr]:px-4 max-sm:[&_tr]:py-3",
  "max-sm:[&_tr+tr]:border-t max-sm:[&_tr+tr]:border-separator-border",
  "max-sm:[&_td]:block max-sm:[&_td]:min-w-0 max-sm:[&_td]:max-w-full max-sm:[&_td]:border-0 max-sm:[&_td]:p-0 max-sm:[&_td]:text-start max-sm:[&_td]:whitespace-normal",
].join(" ");
