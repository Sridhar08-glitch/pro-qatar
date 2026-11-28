from __future__ import annotations

from django.conf import settings
from django.db import models

from core.models import TimeStamped


class StaffTask(TimeStamped):
    """A to-do for a staff member ("My tasks"), optionally linked to a request, company or individual."""

    title = models.CharField(max_length=200)
    notes = models.TextField(blank=True)
    due_date = models.DateField(null=True, blank=True, db_index=True)
    assignee = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="staff_tasks")
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="created_staff_tasks")
    request = models.ForeignKey("requests_app.Request", null=True, blank=True, on_delete=models.CASCADE, related_name="staff_tasks")
    company = models.ForeignKey("clients.Company", null=True, blank=True, on_delete=models.CASCADE, related_name="staff_tasks")
    individual = models.ForeignKey("clients.Individual", null=True, blank=True, on_delete=models.CASCADE, related_name="staff_tasks")
    done_at = models.DateTimeField(null=True, blank=True)
    done_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")

    class Meta:
        ordering = ["done_at", "due_date", "-id"]


class LifecycleCampaign(TimeStamped):
    """A message to the clients in one lifecycle stage (for example employees about to renew). Sent as in-app notifications plus their channels."""

    DRAFT, SENT = "draft", "sent"
    kind = models.CharField(max_length=10, choices=[("company", "company"), ("employee", "employee")])
    stage_slug = models.SlugField()
    title_en = models.CharField(max_length=200)
    title_ar = models.CharField(max_length=200, blank=True)
    body_en = models.CharField(max_length=500)
    body_ar = models.CharField(max_length=500, blank=True)
    service = models.ForeignKey("catalogue.Service", null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    status = models.CharField(max_length=6, default=DRAFT, choices=[(DRAFT, DRAFT), (SENT, SENT)])
    created_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sent_by = models.ForeignKey(settings.AUTH_USER_MODEL, null=True, blank=True, on_delete=models.SET_NULL, related_name="+")
    sent_at = models.DateTimeField(null=True, blank=True)
    recipients = models.PositiveIntegerField(default=0)

    class Meta:
        ordering = ["-created_at", "-id"]


class UpsellDismissal(models.Model):
    """A staff member hid an upsell suggestion (per staff user, optionally until a date, undoable)."""

    user = models.ForeignKey(settings.AUTH_USER_MODEL, on_delete=models.CASCADE, related_name="+")
    key = models.CharField(max_length=80)
    until = models.DateField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = [("user", "key")]
