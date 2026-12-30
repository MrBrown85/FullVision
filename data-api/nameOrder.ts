// The order of a class list by last name, the same in every list that goes by it.

interface Named {
  readonly firstName: string;
  readonly lastName: string;
}

/** Someone with one name goes by it. */
const sortsBy = ({ firstName, lastName }: Named): string => lastName || firstName;

export const byLastName = (one: Named, other: Named): number =>
  sortsBy(one).localeCompare(sortsBy(other)) || one.firstName.localeCompare(other.firstName);
