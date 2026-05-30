# animus-subject-epa-echo-facilities

EPA ECHO regulated facilities subject backend plugin for Animus.

This plugin reads the official EPA Enforcement and Compliance History Online (ECHO) All Media Programs Facility Search web services and exposes regulated facility metadata, compliance status, inspection counts, enforcement action dates, penalties, programs, FRS registry IDs, and watershed fields as `epa.echo_facility` subjects.

## Install

```sh
animus plugin install launchapp-dev/animus-subject-epa-echo-facilities
```

## Use

```sh
animus subject list --kind epa.echo_facility --limit 5 --json
```

```sh
animus subject get --kind epa.echo_facility --id epa.echo_facility:110064605235 --json
```

## Configuration

- `EPA_ECHO_FACILITIES_API_URL`: optional EPA ECHO API base URL. Defaults to `https://echodata.epa.gov/echo`.
- `EPA_ECHO_FACILITIES_STATE`: optional comma-separated state abbreviation filter, for example `MD` or `MD,VA`.
- `EPA_ECHO_FACILITIES_REGION`: optional comma-separated EPA region filter, for example `03`.
- `EPA_ECHO_FACILITIES_ACTIVE`: optional active operating facility filter: `Y` or `N`. Defaults to `Y`.
- `EPA_ECHO_FACILITIES_MAJOR`: optional major facility filter: `Y` or `N`.
- `EPA_ECHO_FACILITIES_NAME`: optional facility name search sent to EPA ECHO.
- `EPA_ECHO_FACILITIES_NAICS`: optional comma-separated NAICS code filter.
- `EPA_ECHO_FACILITIES_LOCAL_QUERY`: optional local text query applied to ECHO facility rows after fetch.
- `EPA_ECHO_FACILITIES_LIMIT`: optional maximum facility count from 1 to 500. Defaults to 100.

EPA ECHO may throttle public clients that exceed its published request limits. Use narrow filters such as state, region, facility name, NAICS, active status, or major-facility status for routine use.

## Source

- EPA ECHO web services: https://echo.epa.gov/tools/web-services
- EPA ECHO All Media Programs Facility Search services: https://echo.epa.gov/tools/web-services/facility-search-all-data
- EPA ECHO API endpoint: https://echodata.epa.gov/echo/echo_rest_services.get_facilities?output=json&p_st=MD&p_act=Y&p_maj=Y
- EPA ECHO All Data Search Services PDF: https://echo.epa.gov/system/files/ECHO%20All%20Data%20Search%20Services_v3.pdf
