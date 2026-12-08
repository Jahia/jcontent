import {deleteUser, jfaker} from '@jahia/cypress';
import gql from 'graphql-tag';

// The sites and users of a spec start with its prefix, so the next run removes what a failed run left behind
export const staleFixtures = (prefix: string) => ({
    uniqueName: (kind: string) => `${prefix}${kind}${jfaker.string.alphanumeric({length: 8, casing: 'lower'})}`,
    removeStaleFixtures: () => {
        cy.apollo({
            fetchPolicy: 'no-cache',
            query: gql`query staleFixtures($sites: String!, $users: String!) {
                jcr {
                    sites: nodesByQuery(query: $sites) { nodes { name } }
                    users: nodesByQuery(query: $users) { nodes { name } }
                }
            }`,
            variables: {
                sites: `SELECT * FROM [jnt:virtualsite] WHERE ISDESCENDANTNODE('/sites') AND LOCALNAME() LIKE '${prefix}%'`,
                users: `SELECT * FROM [jnt:user] WHERE ISDESCENDANTNODE('/users') AND LOCALNAME() LIKE '${prefix}%'`
            }
        }).then(result => {
            result.data.jcr.sites.nodes.forEach(({name}) => cy.executeGroovy('jcontent/deleteSite.groovy', {SITEKEY: name}));
            result.data.jcr.users.nodes.forEach(({name}) => deleteUser(name));
        });
    }
});
