import React, {useState} from 'react';
import {DisplayAction} from '@jahia/ui-extender';
import {Button, Menu, MoreVert} from '@jahia/moonstone';
import {MenuItemRenderer} from '~/JContent/MenuItemRenderer';
import PropTypes from 'prop-types';

const ThreeDotsMenu = ({actionKeys}) => {
    const menuContainerRef = React.useRef(null);
    const [anchorEl, setAnchorEl] = useState(null);

    return (
        <div ref={menuContainerRef}>
            <Button
                variant="ghost"
                icon={<MoreVert/>}
                onClick={() => setAnchorEl(menuContainerRef)}
            />
            <Menu
                isDisplayed={Boolean(anchorEl)}
                anchorEl={anchorEl}
                transformElOrigin={{vertical: 'top', horizontal: 'right'}}
                onClose={() => setAnchorEl(null)}
            >
                {actionKeys.map(actionKey => (
                    <DisplayAction
                        key={actionKey}
                        actionKey={actionKey}
                        render={MenuItemRenderer}
                        data-sel-role={`headerAction-${actionKey}`}
                    />
                ))}
            </Menu>
        </div>
    );
};

ThreeDotsMenu.propTypes = {
    actionKeys: PropTypes.arrayOf(PropTypes.string).isRequired
};

// The menu unmounts with its last action, so it never comes back open
const HeaderThreeDotsActions = ({actionKeys}) => (actionKeys.length === 0 ? null : <ThreeDotsMenu actionKeys={actionKeys}/>);

HeaderThreeDotsActions.propTypes = {
    actionKeys: PropTypes.arrayOf(PropTypes.string).isRequired
};

export default HeaderThreeDotsActions;
