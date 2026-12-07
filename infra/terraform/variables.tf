variable "aws_region" {
  description = "AWS deployment region. Defaults to Sydney to match the existing project setup."
  type = string
  default = "ap-southeast-2"
}
variable "project_name" {
  type = string
  default = "beacon"
}
variable "environment" {
  type = string
  default = "dev"
}
variable "cluster_version" {
  type = string
  default = "1.34"
}
variable "node_instance_types" {
  description = "EKS worker instance types. Review cost before applying."
  type = list(string)
  default = ["t3.medium"]
}
variable "desired_nodes" { type = number; default = 1 }
variable "min_nodes" { type = number; default = 1 }
variable "max_nodes" { type = number; default = 2 }

variable "cluster_endpoint_public_access_cidrs" {
  description = "Public IPv4 CIDRs allowed to reach the EKS Kubernetes API. Set this to your own public IP/32 before applying."
  type        = list(string)
  default     = ["127.0.0.1/32"]
}
