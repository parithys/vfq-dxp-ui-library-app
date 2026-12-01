import { Button } from '../ui/button';
import { Icon } from './Icon';
import { Tooltip } from './Tooltip';
import { EYE_ICON } from '../../assets/icons/index';


/** The "Customer view" toggle (its button reads "Showing to customer" while sharing; the container's outline marks where the shared content ends): the one button every journey screen and the completion page use. */
export function CustomerViewButton({ viewOpen, onToggle }: { viewOpen: boolean; onToggle: () => void }) {
  return (
    <>
      <Tooltip
        content={viewOpen ? 'The customer can see this section. Click to stop sharing.' : 'Show this section to the customer'}
        placement="bottom"
      >
        <Button
          variant={viewOpen ? 'default' : 'secondary'}
          size="sm"
          onClick={onToggle}
          aria-pressed={viewOpen}
          className={viewOpen ? '' : 'customer-view-btn'}
        >
          {viewOpen && (
            <span aria-hidden="true" className="relative flex size-2">
              <span className="ping-ring" />
              <span className="relative inline-flex dot bg-accent-on" />
            </span>
          )}
          <Icon path={EYE_ICON} className="size-4 " />
          {viewOpen ? 'Showing to customer' : 'Customer view'}
        </Button>
      </Tooltip>
    </>
  );
}
