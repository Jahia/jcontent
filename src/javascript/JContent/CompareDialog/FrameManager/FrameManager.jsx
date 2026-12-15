import Frame from './Frame';
import React, {useEffect, useRef, useState} from 'react';
import {useQuery, useSubscription} from '@apollo/client';
import {RenderUrl} from './FrameManager.gql-queries';
import {shallowEqual, useSelector} from 'react-redux';
import styles from './FrameManager.scss';
import clsx from 'clsx';
import {Typography} from '@jahia/moonstone';
import {resolveUrlForLiveOrPreview} from '../../JContent.utils';
import {useTranslation} from 'react-i18next';
import {
    SubscribeToPublicationData
} from '../../PublicationStatus/PublicationNotification/PublicationNotification.gql-subscription';
import {useHighlightDifferences} from '../useHighlightDifferences';

const FrameManager = () => {
    const {t} = useTranslation('jcontent');
    const leftFrame = useRef();
    const rightFrame = useRef();
    // The page that each frame shows, after its last load. A page of another origin gives null.
    const [stagingPage, setStagingPage] = useState();
    const [livePage, setLivePage] = useState();
    const {path, showHighlights, reloadCount, language} = useSelector(state => ({
        path: state.jcontent.compareStagingAndLive.path,
        showHighlights: state.jcontent.compareStagingAndLive.showHighlights,
        reloadCount: state.jcontent.compareStagingAndLive.reloadCount,
        language: state.language
    }), shallowEqual);
    const {data} = useQuery(RenderUrl, {variables: {
        path: path,
        language: language
    }, skip: !path});

    const refresh = () => {
        leftFrame.current.contentWindow.location.reload();
        rightFrame.current.contentWindow.location.reload();
    };

    // Reload both frames
    useEffect(() => {
        if (reloadCount > 0) {
            refresh();
        }
    }, [reloadCount]);

    useHighlightDifferences({newDocument: stagingPage, originalDocument: livePage, enabled: showHighlights});

    // Load frames
    useEffect(() => {
        if (leftFrame.current && data?.jcr?.result?.renderUrlEdit) {
            leftFrame.current.contentWindow.location.href = `${resolveUrlForLiveOrPreview(data.jcr.result.renderUrlEdit, false)}?comparisonMode`;
        }

        if (rightFrame.current && data?.jcr?.result?.renderUrlLive) {
            rightFrame.current.contentWindow.location.href = `${resolveUrlForLiveOrPreview(data.jcr.result.renderUrlLive, true, data.jcr.result.site.serverName)}?comparisonMode`;
        }
    }, [leftFrame, rightFrame, data]);

    // Refresh upon publication
    useSubscription(SubscribeToPublicationData, {
        fetchPolicy: 'network-only',
        onData: ({data}) => {
            if (data?.data?.subscribeToPublicationJob?.state === 'FINISHED') {
                refresh();
            }
        }
    });

    return (
        <>
            <div className={clsx('flexRow_nowrap', styles.stagingOrLiveHeading)}>
                <Typography className={styles.fiftyPercentWidth} variant="subheading">{t('jcontent:label.contentManager.contentPreview.staging')}</Typography>
                <Typography className={styles.fiftyPercentWidth} variant="subheading">{t('jcontent:label.contentManager.contentPreview.live')}</Typography>
            </div>
            <div className={styles.frameContainer}>
                <div className={styles.fiftyPercentWidth}>
                    <Frame ref={leftFrame} role="staging-frame" onLoad={e => setStagingPage(e.currentTarget.contentDocument)}/>
                </div>
                <div className={clsx(styles.fiftyPercentWidth, styles.leftMargin)}>
                    <Frame ref={rightFrame} role="live-frame" onLoad={e => setLivePage(e.currentTarget.contentDocument)}/>
                </div>
            </div>
        </>
    );
};

export default FrameManager;
