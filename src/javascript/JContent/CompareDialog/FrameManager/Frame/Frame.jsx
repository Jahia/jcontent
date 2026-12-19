import React, {forwardRef} from 'react';
import PropTypes from 'prop-types';

const Frame = forwardRef(function ({role, onLoad}, ref) {
    return (
        <iframe ref={ref}
                data-sel-role={role}
                width="100%"
                height="100%"
                onLoad={onLoad}
        />
    );
});

Frame.propTypes = {
    role: PropTypes.string,
    onLoad: PropTypes.func
};

export default Frame;
