# Scheduled Task Setup for ProQatar

Three management commands need to run on a schedule:

| Command | Schedule | Purpose |
|---|---|---|
| `send_expiry_alerts` | Daily at 07:00 | Notify clients of expiring documents/visas |
| `reconcile_payments` | Every 10 minutes | Sync payment gateway status with local records |
| `purge_retention` | Daily at 02:00 | Delete data past its retention window |

---

## Linux / macOS — crontab

### Prerequisites

Set `DATABASE_URL` and `DJANGO_SECRET_KEY` as environment variables in the
crontab file or in a file you source. The safest approach is to write them at
the top of the crontab:

```
DATABASE_URL=postgresql://proqatar:YOURPASSWORD@localhost:5432/proqatar
DJANGO_SECRET_KEY=your-production-secret-key
PRIVATE_STORAGE_ROOT=/var/proqatar/private_media
ALLOWED_HOSTS=*
```

### Example crontab

Edit with `crontab -e` (as the app user, e.g. `deploy`):

```crontab
# ProQatar scheduled tasks
DATABASE_URL=postgresql://proqatar:YOURPASSWORD@localhost:5432/proqatar
DJANGO_SECRET_KEY=your-production-secret-key
PRIVATE_STORAGE_ROOT=/var/proqatar/private_media
ALLOWED_HOSTS=*

# send_expiry_alerts — daily at 07:00
0 7 * * * /path/to/venv/bin/python /path/to/proqatar/backend/manage.py send_expiry_alerts >> /var/log/proqatar/send_expiry_alerts.log 2>&1

# reconcile_payments — every 10 minutes
*/10 * * * * /path/to/venv/bin/python /path/to/proqatar/backend/manage.py reconcile_payments >> /var/log/proqatar/reconcile_payments.log 2>&1

# purge_retention — daily at 02:00
0 2 * * * /path/to/venv/bin/python /path/to/proqatar/backend/manage.py purge_retention >> /var/log/proqatar/purge_retention.log 2>&1
```

Replace `/path/to/venv` and `/path/to/proqatar` with actual paths.

Create the log directory first:

```bash
sudo mkdir -p /var/log/proqatar
sudo chown deploy:deploy /var/log/proqatar
```

### Docker variant

If the backend runs in Docker, use `docker exec` instead:

```crontab
0 7    * * * docker exec proqatar-backend-1 python manage.py send_expiry_alerts
*/10   * * * * docker exec proqatar-backend-1 python manage.py reconcile_payments
0 2    * * * docker exec proqatar-backend-1 python manage.py purge_retention
```

---

## Windows — Task Scheduler XML

Import each XML file with:

```powershell
Register-ScheduledTask -Xml (Get-Content "send_expiry_alerts.xml" -Raw) -TaskName "ProQatar - send_expiry_alerts" -Force
```

Adjust the `<Command>` path to match your Python installation and repo location.

---

### send_expiry_alerts.xml — Daily at 07:00

```xml
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>ProQatar: send expiry alerts to clients (daily 07:00)</Description>
  </RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <StartBoundary>2024-01-01T07:00:00</StartBoundary>
      <ScheduleByDay>
        <DaysInterval>1</DaysInterval>
      </ScheduleByDay>
    </CalendarTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>Password</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT1H</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>C:\path\to\venv\Scripts\python.exe</Command>
      <Arguments>C:\path\to\proqatar\backend\manage.py send_expiry_alerts</Arguments>
      <WorkingDirectory>C:\path\to\proqatar\backend</WorkingDirectory>
    </Exec>
  </Actions>
  <EnvironmentVariables>
    <Variable>
      <Name>DATABASE_URL</Name>
      <Value>postgresql://proqatar:YOURPASSWORD@localhost:5432/proqatar</Value>
    </Variable>
    <Variable>
      <Name>DJANGO_SECRET_KEY</Name>
      <Value>your-production-secret-key</Value>
    </Variable>
    <Variable>
      <Name>PRIVATE_STORAGE_ROOT</Name>
      <Value>C:\proqatar\private_media</Value>
    </Variable>
  </EnvironmentVariables>
</Task>
```

---

### reconcile_payments.xml — Every 10 minutes

```xml
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>ProQatar: reconcile payment gateway records (every 10 minutes)</Description>
  </RegistrationInfo>
  <Triggers>
    <TimeTrigger>
      <StartBoundary>2024-01-01T00:00:00</StartBoundary>
      <Repetition>
        <Interval>PT10M</Interval>
        <StopAtDurationEnd>false</StopAtDurationEnd>
      </Repetition>
    </TimeTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>Password</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT9M</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>C:\path\to\venv\Scripts\python.exe</Command>
      <Arguments>C:\path\to\proqatar\backend\manage.py reconcile_payments</Arguments>
      <WorkingDirectory>C:\path\to\proqatar\backend</WorkingDirectory>
    </Exec>
  </Actions>
  <EnvironmentVariables>
    <Variable>
      <Name>DATABASE_URL</Name>
      <Value>postgresql://proqatar:YOURPASSWORD@localhost:5432/proqatar</Value>
    </Variable>
    <Variable>
      <Name>DJANGO_SECRET_KEY</Name>
      <Value>your-production-secret-key</Value>
    </Variable>
    <Variable>
      <Name>PRIVATE_STORAGE_ROOT</Name>
      <Value>C:\proqatar\private_media</Value>
    </Variable>
  </EnvironmentVariables>
</Task>
```

---

### purge_retention.xml — Daily at 02:00

```xml
<?xml version="1.0" encoding="UTF-16"?>
<Task version="1.2" xmlns="http://schemas.microsoft.com/windows/2004/02/mit/task">
  <RegistrationInfo>
    <Description>ProQatar: purge data past its retention window (daily 02:00)</Description>
  </RegistrationInfo>
  <Triggers>
    <CalendarTrigger>
      <StartBoundary>2024-01-01T02:00:00</StartBoundary>
      <ScheduleByDay>
        <DaysInterval>1</DaysInterval>
      </ScheduleByDay>
    </CalendarTrigger>
  </Triggers>
  <Principals>
    <Principal id="Author">
      <LogonType>Password</LogonType>
      <RunLevel>LeastPrivilege</RunLevel>
    </Principal>
  </Principals>
  <Settings>
    <MultipleInstancesPolicy>IgnoreNew</MultipleInstancesPolicy>
    <DisallowStartIfOnBatteries>false</DisallowStartIfOnBatteries>
    <StopIfGoingOnBatteries>false</StopIfGoingOnBatteries>
    <ExecutionTimeLimit>PT2H</ExecutionTimeLimit>
    <Priority>7</Priority>
  </Settings>
  <Actions Context="Author">
    <Exec>
      <Command>C:\path\to\venv\Scripts\python.exe</Command>
      <Arguments>C:\path\to\proqatar\backend\manage.py purge_retention</Arguments>
      <WorkingDirectory>C:\path\to\proqatar\backend</WorkingDirectory>
    </Exec>
  </Actions>
  <EnvironmentVariables>
    <Variable>
      <Name>DATABASE_URL</Name>
      <Value>postgresql://proqatar:YOURPASSWORD@localhost:5432/proqatar</Value>
    </Variable>
    <Variable>
      <Name>DJANGO_SECRET_KEY</Name>
      <Value>your-production-secret-key</Value>
    </Variable>
    <Variable>
      <Name>PRIVATE_STORAGE_ROOT</Name>
      <Value>C:\proqatar\private_media</Value>
    </Variable>
  </EnvironmentVariables>
</Task>
```

---

## Notes

- **Overlap protection**: The `MultipleInstancesPolicy: IgnoreNew` setting (Windows) and the fact that cron doesn't launch overlapping jobs by default (Linux) prevent pile-ups. For the 10-minute payment reconciler the execution time limit is set to PT9M so a slow run never overlaps the next trigger.
- **Logging (Linux)**: Consider rotating logs with `logrotate`. Add `/var/log/proqatar/*.log` to a logrotate config with `weekly rotate 4 compress`.
- **Alerting**: Pipe failures to your alerting system by adding `|| curl -s https://your-alert-webhook/...` at the end of each crontab line.
